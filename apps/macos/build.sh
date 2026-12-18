#!/bin/sh
# Builds apps/macos/build/SwitchboardCity.app: Release (-O, whole module), dead-code stripped, ad-hoc signed.
#   ./build.sh            universal (arm64 + x86_64)
#   ./build.sh --arm64    Apple Silicon only (faster local builds)
# Needs the Xcode command line tools (swiftc, lipo, codesign). The app itself needs no Node or other runtime.
set -eu
HERE=$(cd "$(dirname "$0")" && pwd)
ROOT=$(cd "$HERE/../.." && pwd)
OUT="$HERE/build"
APP="$OUT/SwitchboardCity.app"
MIN=13.0
ARCHS="arm64 x86_64"
[ "${1:-}" = "--arm64" ] && ARCHS="arm64"

# Keep big builds off a Mac that is already deep in swap (the operator's rule: never above 30 GB used).
used=$(sysctl -n vm.swapusage 2>/dev/null | sed -n 's/.*used = \([0-9.]*\)M.*/\1/p')
if [ -n "$used" ] && [ "${used%.*}" -gt 30720 ]; then echo "build.sh: swap use is ${used} MB (> 30 GB); not building." >&2; exit 1; fi

VERSION=$(sed -n 's/^  "version": "\(.*\)",$/\1/p' "$ROOT/package.json")
[ -n "$VERSION" ] || { echo "build.sh: no version in package.json" >&2; exit 1; }

rm -rf "$APP" "$OUT/obj"
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources/web/pkg" "$OUT/obj"

BINS=""
for a in $ARCHS; do
  xcrun swiftc -O -wmo -target "$a-apple-macos$MIN" -module-name SwitchboardCity \
    -Xlinker -dead_strip -Xlinker -dead_strip_dylibs \
    "$HERE"/Sources/app/*.swift -o "$OUT/obj/SwitchboardCity-$a"
  xcrun swiftc -O -wmo -target "$a-apple-macos$MIN" -module-name scity \
    -Xlinker -dead_strip "$HERE"/Sources/scity/*.swift -o "$OUT/obj/scity-$a"
  BINS="$BINS $OUT/obj/SwitchboardCity-$a"; CLIS="${CLIS:-} $OUT/obj/scity-$a"
done
# shellcheck disable=SC2086
xcrun lipo -create $BINS -output "$APP/Contents/MacOS/SwitchboardCity"
# shellcheck disable=SC2086
xcrun lipo -create $CLIS -output "$APP/Contents/MacOS/scity"
xcrun strip -x "$APP/Contents/MacOS/SwitchboardCity" "$APP/Contents/MacOS/scity"

sed "s/__VERSION__/$VERSION/g" "$HERE/Info.plist" > "$APP/Contents/Info.plist"
cp "$HERE"/Resources/* "$APP/Contents/Resources/" 2>/dev/null || true
cp "$HERE/web/index.html" "$HERE/web/app.js" "$APP/Contents/Resources/web/"

# The package's runtime files only: no tests, fixtures, templates, docs or tools.
cp "$ROOT/index.js" "$APP/Contents/Resources/web/pkg/"
for d in contract engine render host worlds adapters overlays; do
  rsync -a --exclude 'test/' --exclude 'fixtures/' --exclude '_template/' --exclude '*.md' --exclude '.DS_Store' \
    "$ROOT/$d" "$APP/Contents/Resources/web/pkg/"
done

codesign --force --sign - --options runtime --timestamp=none "$APP/Contents/MacOS/scity"
codesign --force --sign - --options runtime --timestamp=none "$APP"
rm -rf "$OUT/obj"
echo "built $APP ($VERSION, $ARCHS, $(du -sh "$APP" | cut -f1))"
