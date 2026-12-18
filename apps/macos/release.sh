#!/bin/sh
# Builds the universal app, zips it and (with --publish) ships it.
#   ./release.sh             build.sh (universal), build/SwitchboardCity-<version>.zip, prints the sha256
#   ./release.sh --publish   also: GitHub Release v<version> on matthxie/switchboard-city (zip uploaded, clobbers) and the
#                            Homebrew cask in matthxie/homebrew-tap (clone to a temp dir, rewrite version + sha256, push)
# Version comes from package.json. Needs gh (logged in) and git for --publish.
set -eu
HERE=$(cd "$(dirname "$0")" && pwd)
ROOT=$(cd "$HERE/../.." && pwd)
REPO=matthxie/switchboard-city
TAP=matthxie/homebrew-tap
PUBLISH=0
[ "${1:-}" = "--publish" ] && PUBLISH=1

VERSION=$(sed -n 's/^  "version": "\(.*\)",$/\1/p' "$ROOT/package.json")
[ -n "$VERSION" ] || { echo "release.sh: no version in package.json" >&2; exit 1; }

"$HERE/build.sh"
ZIP="$HERE/build/SwitchboardCity-$VERSION.zip"
rm -f "$ZIP"
ditto -c -k --keepParent "$HERE/build/SwitchboardCity.app" "$ZIP"
SHA=$(shasum -a 256 "$ZIP" | cut -d' ' -f1)
echo "zip    $ZIP"
echo "sha256 $SHA"
[ "$PUBLISH" = 1 ] || exit 0

TAG="v$VERSION"
if gh release view "$TAG" --repo "$REPO" >/dev/null 2>&1; then
  gh release upload "$TAG" "$ZIP" --repo "$REPO" --clobber
else
  gh release create "$TAG" "$ZIP" --repo "$REPO" --title "Switchboard City $VERSION" --notes "Switchboard City $VERSION for macOS 13 or newer."
fi

TMP=$(mktemp -d "${TMPDIR:-/tmp}/sbc-tap.XXXXXX")
trap 'rm -rf "$TMP"' EXIT INT TERM
gh repo clone "$TAP" "$TMP/tap" -- --quiet
CASK="$TMP/tap/Casks/switchboard-city.rb"
sed -e "s/^  version \".*\"/  version \"$VERSION\"/" -e "s/^  sha256 \".*\"/  sha256 \"$SHA\"/" "$CASK" > "$CASK.new"
mv "$CASK.new" "$CASK"
cd "$TMP/tap"
if git diff --quiet; then
  echo "tap: cask already at $VERSION"
else
  git add Casks/switchboard-city.rb
  git commit -q -m "switchboard-city $VERSION" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
  git push -q origin HEAD
  echo "tap: pushed switchboard-city $VERSION"
fi
