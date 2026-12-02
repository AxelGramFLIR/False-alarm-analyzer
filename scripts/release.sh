#!/bin/bash
# Creates a new release with an automatically assigned version number.
#
#   ./scripts/release.sh patch     3.1.0 -> 3.1.1   (bug fixes)
#   ./scripts/release.sh minor     3.1.0 -> 3.2.0   (new features)
#   ./scripts/release.sh major     3.1.0 -> 4.0.0   (incompatible changes)
#   ./scripts/release.sh 3.4.0     explicit version
#
# What it does:
#   1. computes the new version from electron/package.json (single version source for both apps)
#   2. writes it to electron/package.json + package-lock.json
#   3. turns "## [Unreleased]" in CHANGELOG.md into "## [x.y.z] - <date>" and updates the compare links
#   4. commits "Release vx.y.z", creates the tag vx.y.z and pushes both
# GitHub Actions then builds the Windows/macOS installers and publishes the GitHub release
# with the changelog section as release notes.
set -euo pipefail

cd "$(dirname "$0")/.."
BUMP="${1:-}"
if [ -z "$BUMP" ]; then
  sed -n '2,15p' "$0" | sed 's/^# \{0,1\}//'
  exit 1
fi

if [ -n "$(git status --porcelain)" ]; then
  echo "❌ Uncommitted changes – commit or stash them first." >&2
  git status --short >&2
  exit 1
fi

CURRENT=$(sed -n 's/^  "version": "\(.*\)",/\1/p' electron/package.json | head -1)
IFS=. read -r MA MI PA <<< "$CURRENT"
case "$BUMP" in
  major) NEW="$((MA + 1)).0.0" ;;
  minor) NEW="$MA.$((MI + 1)).0" ;;
  patch) NEW="$MA.$MI.$((PA + 1))" ;;
  [0-9]*.[0-9]*.[0-9]*) NEW="$BUMP" ;;
  *) echo "❌ Unknown argument: $BUMP (use patch, minor, major or x.y.z)" >&2; exit 1 ;;
esac
TAG="v$NEW"
if git rev-parse -q --verify "refs/tags/$TAG" >/dev/null; then
  echo "❌ Tag $TAG already exists." >&2
  exit 1
fi

# Unreleased section must not be empty
NOTES=$(awk '/^## \[Unreleased\]/{f=1; next} /^## \[/{f=0} f' CHANGELOG.md | grep -v '^[[:space:]]*$' || true)
if [ -z "$NOTES" ]; then
  echo "❌ CHANGELOG.md has no entries under '## [Unreleased]'." >&2
  exit 1
fi

echo "📦 $CURRENT → $NEW"

# 1. version in package.json / package-lock.json (top-level entries only)
python3 - "$NEW" << 'PY'
import json, sys
new = sys.argv[1]
for path in ["electron/package.json", "electron/package-lock.json"]:
    with open(path, encoding="utf-8") as f:
        data = json.load(f)
    data["version"] = new
    if path.endswith("lock.json") and "" in data.get("packages", {}):
        data["packages"][""]["version"] = new
    with open(path, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=2, ensure_ascii=False)
        f.write("\n")
PY

# 2. CHANGELOG: Unreleased -> new version, compare links
python3 - "$NEW" "$CURRENT" << 'PY'
import datetime, re, sys
new, old = sys.argv[1], sys.argv[2]
repo = "https://github.com/AxelGramFLIR/False-alarm-analyzer"
path = "CHANGELOG.md"
s = open(path, encoding="utf-8").read()
today = datetime.date.today().isoformat()
s = s.replace("## [Unreleased]\n", f"## [Unreleased]\n\n## [{new}] - {today}\n", 1)
s = re.sub(r"^\[Unreleased\]: .*$", f"[Unreleased]: {repo}/compare/v{new}...HEAD\n[{new}]: {repo}/compare/v{old}...v{new}",
           s, count=1, flags=re.M)
open(path, "w", encoding="utf-8").write(s)
PY

git add electron/package.json electron/package-lock.json CHANGELOG.md
git commit -q -m "Release $TAG" -m "Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>"
git tag -a "$TAG" -m "False alarm analyzer $NEW"
git push -q origin HEAD
git push -q origin "$TAG"

echo "✅ Released $TAG"
echo "   Build + release: https://github.com/AxelGramFLIR/False-alarm-analyzer/actions"
echo "   Download page:   https://github.com/AxelGramFLIR/False-alarm-analyzer/releases/tag/$TAG"
