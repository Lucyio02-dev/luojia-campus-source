#!/usr/bin/env bash
set -euo pipefail

site=$1
repository=$2
branch=$3
source_commit=$4

if [[ ! $branch =~ ^(main|pr-[1-9][0-9]*-[0-9a-f]{12})$ || ! $source_commit =~ ^[0-9a-f]{40}$ ]]; then
  echo 'Invalid deployment target' >&2
  exit 1
fi

git_site() {
  git -C "$repository" "$@"
}

new_preview=false
if [[ $branch != main ]]; then
  if git_site ls-remote --exit-code --heads origin "refs/heads/$branch" >/dev/null; then
    git_site fetch origin "refs/heads/$branch"
    git_site switch --detach FETCH_HEAD
  else
    status=$?
    if [[ $status -ne 2 ]]; then
      exit "$status"
    fi
    new_preview=true
  fi
fi

if [[ -n $(git_site status --porcelain) || -n $(git_site ls-files -s | awk '$1 == "120000" || $1 == "160000" { print }') ]]; then
  echo 'Expected a clean static repository without symlinks or submodules' >&2
  exit 1
fi
if [[ ! -f $repository/.nojekyll || ! -f $repository/tour/index.html ]]; then
  echo 'The static repository is missing .nojekyll or the legacy tour redirect' >&2
  exit 1
fi

cp -R "$site/." "$repository/"
(cd "$site" && find . -type f -print0) |
  git_site --literal-pathspecs -c core.autocrlf=false add --pathspec-from-file=- --pathspec-file-nul

if [[ -n $(git_site diff --cached --name-only --diff-filter=D) ]]; then
  echo 'The release would remove files from the static repository' >&2
  exit 1
fi
git_site ls-files -z | python3 -c '
from pathlib import Path
import sys

root = Path(sys.argv[1])
for item in sys.stdin.buffer.read().split(b"\0"):
    if not item:
        continue
    path = root / item.decode("utf-8")
    if path.suffix.lower() in {".mp4", ".mov", ".webm", ".m4v", ".avi", ".mkv"} or path.stat().st_size > 25 * 1024**2:
        sys.exit(f"Blocked static release file: {path.relative_to(root)}")
' "$repository"

if [[ $new_preview == true ]] || ! git_site diff --cached --quiet; then
  git_site -c user.name='github-actions[bot]' \
    -c user.email='41898282+github-actions[bot]@users.noreply.github.com' \
    commit --allow-empty -m "Deploy campus site from $source_commit"
fi

git_site push origin "HEAD:refs/heads/$branch"
printf 'static_sha=%s\n' "$(git_site rev-parse HEAD)" >>"$GITHUB_OUTPUT"
