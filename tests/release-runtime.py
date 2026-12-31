"""Compare a clean distribution with the reviewed runtime and offline document."""
from pathlib import Path
from hashlib import sha256
import json
import re

ROOT = Path(__file__).resolve().parents[1]


def fingerprint(path):
    if path.is_symlink() or path.resolve() != path:
        raise ValueError(f'Unexpected link: {path}')
    with path.open('rb') as source:
        h = sha256()
        for block in iter(lambda: source.read(1024 * 1024), b''):
            h.update(block)
    return h.hexdigest()


def check():
    reference = json.loads((ROOT / 'tests/runtime-baseline.json').read_text(encoding='utf-8'))
    version = json.loads((ROOT / 'package.json').read_text(encoding='utf-8'))['version']
    if not re.fullmatch(r'[0-9]+\.[0-9]+\.[0-9]+', version):
        raise ValueError('Invalid release version')
    expected = reference['site']
    folder = ROOT / 'dist'
    actual = {p.relative_to(folder).as_posix(): fingerprint(p)
              for p in sorted(folder.rglob('*')) if p.is_file()}
    diff = {k: [expected.get(k), actual.get(k)] for k in sorted(set(expected) | set(actual))
            if expected.get(k) != actual.get(k)}
    html = fingerprint(ROOT / f'珞珈漫游·校园版{version}.html')
    report = dict(version=version, baseline=reference['source'], expected=len(expected),
                  actual=len(actual), differences=diff, offline_sha256=html,
                  offline_matches=html == reference['offline'])
    print(json.dumps(report, indent=2))
    if diff or not report['offline_matches'] or 'index.html' not in expected:
        raise SystemExit('Build differs from the reviewed baseline. Review the change before release.')


if __name__ == '__main__':
    check()
