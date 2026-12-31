"""Verify a CI artifact and copy only the site's approved public files."""

import argparse
import hashlib
import json
import re
import shutil
import stat
import time
from http.client import HTTPException
from io import BytesIO
from pathlib import Path
from urllib.error import URLError
from urllib.parse import urljoin
from urllib.request import Request, urlopen
from zipfile import BadZipFile, ZipFile


ROOT = Path(__file__).resolve().parents[2]
VERSION = json.loads((ROOT / 'package.json').read_text(encoding='utf-8'))['version']
if not isinstance(VERSION, str) or not re.fullmatch(r'(?:0|[1-9][0-9]*)(?:\.(?:0|[1-9][0-9]*)){2}', VERSION):
    raise ValueError('Expected a numeric major.minor.patch version in package.json')
TITLE = '珞珈漫游·校园版' + VERSION
ASSET = re.compile(r'(?:assets/[A-Za-z0-9_-]+\.(?:js|css)|'
                   r'(?:places|props|terrain|materials|survey|(?:first|lite)/(?:materials|survey))/'
                   r'[A-Za-z0-9_-]+\.(?:bin|jpg|png|webp))')
PUBLIC_DOCS = {'DATA.md', 'REFERENCES.md', 'LICENSES.txt', 'LICENSE', 'ASSET_LICENSE.md'}
PACKAGE_DOCS = {'ACCEPTANCE.md', 'DEVELOPMENT.md', 'README.md', 'tools/hpc/README.md',
                'research/gis/north.osm', 'research/ying/oldhall-photos.md',
                'research/ying/oldlibrary-photos.md', 'research/ying/songqing-photos.md',
                'research/ying/sources.md', 'research/ying/spring-methods.md',
                'docs/screenshots/campus-overview.jpg', 'docs/screenshots/cherry-avenue.jpg',
                'docs/screenshots/luoying-lake.jpg'}
REPORT = re.compile(r'reports/[A-Za-z0-9_-]+\.json')
LOCAL_LINK = re.compile(rb'(?:src|href)="\./(assets/[A-Za-z0-9_-]+\.(?:js|css))"')
SHA = re.compile(r'[0-9a-f]{40}')
DIGEST = re.compile(r'[0-9a-f]{64}')
FILE_LIMIT = 25 * 1024**2
ARCHIVE_LIMIT = 200 * 1024**2
METADATA_LIMIT = 64 * 1024


def require(condition, message):
    if not condition:
        raise ValueError(message)


def sha256(data):
    return hashlib.sha256(data).hexdigest()


def make_artifact(destination, head, commit):
    require(SHA.fullmatch(head) and SHA.fullmatch(commit), 'Invalid source commit')
    destination.mkdir()
    site = destination / 'site.zip'
    shutil.copyfile(ROOT / f'{TITLE}-网站.zip', site)
    (destination / 'build.json').write_text(json.dumps({
        'version': VERSION, 'head': head, 'commit': commit, 'site_sha256': sha256(site.read_bytes()),
    }, indent=2) + '\n', encoding='utf-8')


def inspect_zip(archive, allowed, limit):
    members = {}
    total = 0
    for member in archive.infolist():
        name = member.filename
        require(name == member.orig_filename and allowed(name) and name not in members
                and not member.is_dir() and not member.flag_bits & 1
                and stat.S_IFMT(member.external_attr >> 16) in (0, stat.S_IFREG),
                f'Unexpected archive member: {name!r}')
        require(member.file_size <= limit, f'Oversized archive member: {name!r}')
        total += member.file_size
        require(total <= ARCHIVE_LIMIT, 'Archive is too large')
        members[name] = member
    return members


def public_file(name):
    return name == 'index.html' or name in PUBLIC_DOCS or ASSET.fullmatch(name)


def site_member(name):
    return public_file(name) or name in PACKAGE_DOCS or name == 'MANIFEST.sha256' or REPORT.fullmatch(name)


def verified_site(payload, destination):
    with ZipFile(payload) as site:
        members = inspect_zip(site, site_member, FILE_LIMIT)
        required = {'index.html', 'MANIFEST.sha256'} | PUBLIC_DOCS
        require(required <= members.keys(), 'Site files are missing')
        hashes = {}
        for line in site.read('MANIFEST.sha256').decode('utf-8').splitlines():
            digest, separator, name = line.partition('  ')
            require(separator and DIGEST.fullmatch(digest) and name not in hashes,
                    'Invalid site manifest')
            hashes[name] = digest
        require(hashes.keys() == members.keys() - {'MANIFEST.sha256'}, 'Incomplete site manifest')
        html = site.read('index.html')
        links = entry_links(html)
        require(links <= members.keys(), 'Website entry references missing assets')

        for name in hashes:
            data = site.read(name)
            require(sha256(data) == hashes[name], f'Site hash mismatch: {name}')
            if public_file(name):
                output = destination / name
                output.parent.mkdir(parents=True, exist_ok=True)
                output.write_bytes(data)


def stage(artifact, destination, head, commit):
    require(artifact.is_file() and artifact.stat().st_size <= ARCHIVE_LIMIT, 'Invalid CI artifact')
    with ZipFile(artifact) as upload:
        names = {'build.json', 'site.zip'}
        members = inspect_zip(upload, names.__contains__, ARCHIVE_LIMIT)
        require(names == members.keys(), 'CI artifact is incomplete')
        require(members['build.json'].file_size <= METADATA_LIMIT, 'Artifact metadata is too large')
        record = json.loads(upload.read('build.json'))
        require(SHA.fullmatch(head) and SHA.fullmatch(commit) and record.get('head') == head
                and record.get('commit') == commit, 'CI artifact belongs to a different PR or commit')
        data = upload.read('site.zip')
        require(sha256(data) == record.get('site_sha256'), 'Artifact site hash mismatch')
        destination.mkdir()
        verified_site(BytesIO(data), destination)


def entry_links(html):
    links = {name.decode('ascii') for name in LOCAL_LINK.findall(html)}
    require(any(name.endswith('.js') for name in links) and any(name.endswith('.css') for name in links),
            'Missing site entry script or stylesheet')
    return links


def verify_live(site, base, timeout):
    urls = {'': 'index.html'}
    for name in sorted(entry_links((site / 'index.html').read_bytes())):
        urls[name] = name
    for name in ('LICENSE', 'ASSET_LICENSE.md', 'survey/luoying.bin', 'survey/atlas.bin', 'terrain/relief.bin'):
        urls[name] = name
    if (site / 'tour/index.html').is_file():
        urls['tour/'] = 'tour/index.html'
    expected_files = {route: (site / name).read_bytes() for route, name in urls.items()}
    deadline = time.monotonic() + timeout
    while True:
        try:
            for route, expected in expected_files.items():
                url = urljoin(base, route)
                request = Request(url, headers={
                    'User-Agent': 'LuojiaCampus-DeploymentCheck/1.0 (+https://github.com/Lucyio02-dev/luojia-campus-source)',
                    'Cache-Control': 'no-cache', 'Accept-Encoding': 'identity',
                })
                with urlopen(request, timeout=20) as response:
                    require(response.read(len(expected) + 1) == expected, f'Unexpected bytes at {url}')
            print(f'Verified {len(urls)} live files at {base}', flush=True)
            return
        except (HTTPException, OSError, URLError, ValueError) as error:
            if time.monotonic() >= deadline:
                raise ValueError(f'Deployment did not converge at {base}: {error}') from error
            print(f'Waiting for deployment at {base}: {error}', flush=True)
            time.sleep(15)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest='command', required=True)
    pack = commands.add_parser('pack')
    extract = commands.add_parser('stage')
    extract.add_argument('artifact', type=Path)
    for operation in (pack, extract):
        operation.add_argument('destination', type=Path)
        operation.add_argument('head')
        operation.add_argument('commit')
    verify = commands.add_parser('verify-live')
    verify.add_argument('site', type=Path)
    verify.add_argument('base')
    verify.add_argument('--timeout', type=int, default=600)
    args = parser.parse_args()
    try:
        if args.command == 'pack':
            make_artifact(args.destination, args.head, args.commit)
        elif args.command == 'stage':
            stage(args.artifact, args.destination, args.head, args.commit)
        else:
            verify_live(args.site, args.base, args.timeout)
    except (BadZipFile, AttributeError, KeyError, OSError, TypeError, ValueError) as error:
        parser.exit(1, f'{error}\n')


if __name__ == '__main__':
    main()
