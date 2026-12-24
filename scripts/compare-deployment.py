"""Compare a clean campus build with a static deployment checkout."""

import argparse
from collections import Counter
import hashlib
import json
import os
from pathlib import Path
import re


LICENSE_FILES = {'LICENSE', 'ASSET_LICENSE.md'}
DOCUMENT_SUFFIXES = {'.md', '.txt', '.rst'}
HASHED_BUNDLE = re.compile(r'assets/.+-[A-Za-z0-9_-]{8,}\.(?:js|css)\Z')


def raise_walk_error(error):
    raise error


def files_in(root):
    paths = {}
    for folder, directories, files in os.walk(root, onerror=raise_walk_error):
        directories[:] = [name for name in directories if name != '.git']
        for name in files:
            if name == '.git':
                continue
            path = Path(folder) / name
            if path.is_file():
                paths[path.relative_to(root).as_posix()] = path
    return paths


def normalize_newlines(data):
    return data.replace(b'\r\r\n', b'\n').replace(b'\r\n', b'\n')


def compare_file(name, build, deployed, allow_unpublished_licenses):
    expected = build.read_bytes()
    result = {'path': name, 'build_sha256': hashlib.sha256(expected).hexdigest()}
    if deployed is None:
        result['status'] = 'allowed_unpublished_license' if (
            allow_unpublished_licenses and name in LICENSE_FILES
        ) else 'missing'
        return result

    actual = deployed.read_bytes()
    result['deployment_sha256'] = hashlib.sha256(actual).hexdigest()
    text = name == 'index.html' or name in LICENSE_FILES or build.suffix.lower() in DOCUMENT_SUFFIXES
    if expected == actual:
        result['status'] = 'identical'
    elif text and normalize_newlines(expected) == normalize_newlines(actual):
        result['status'] = 'line_endings_only'
    else:
        result['status'] = 'different_content'
    return result


def compare(build_root, deployment_root, allow_unpublished_licenses):
    build = files_in(build_root)
    deployed = files_in(deployment_root)
    if 'index.html' not in build:
        raise ValueError('The build directory must contain index.html.')

    results = [compare_file(name, build[name], deployed.get(name), allow_unpublished_licenses)
               for name in sorted(build)]
    counts = Counter(result['status'] for result in results)
    extra_files = sorted(deployed.keys() - build.keys())
    return {
        'ok': not (counts['missing'] or counts['different_content']),
        'build_files': len(build),
        'deployment_files': len(deployed),
        'counts': {name: counts[name] for name in ('identical', 'line_endings_only', 'different_content',
                                                   'missing', 'allowed_unpublished_license')},
        'extra_deployment_files': [{'path': name, 'kind': 'hashed_bundle' if HASHED_BUNDLE.fullmatch(name)
                                    else 'other'} for name in extra_files],
        'files': results,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('build', type=Path, help='Clean build output, usually dist')
    parser.add_argument('deployment', type=Path, help='Static deployment directory')
    parser.add_argument('--allow-unpublished-licenses', action='store_true',
                        help='Accept missing deployment copies of LICENSE and ASSET_LICENSE.md')
    args = parser.parse_args()
    for directory in (args.build, args.deployment):
        if not directory.is_dir():
            parser.error(f'Not a directory: {directory}')
    try:
        report = compare(args.build, args.deployment, args.allow_unpublished_licenses)
    except (OSError, ValueError) as error:
        parser.error(str(error))
    print(json.dumps(report, indent=2))
    return 0 if report['ok'] else 1


if __name__ == '__main__':
    raise SystemExit(main())
