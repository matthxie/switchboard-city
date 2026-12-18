#!/bin/sh
# Installs Switchboard City into ~/Applications. No sudo, no admin.
#   curl -fsSL https://raw.githubusercontent.com/matthxie/switchboard-city/main/apps/macos/install.sh | sh
#   curl -fsSL https://raw.githubusercontent.com/matthxie/switchboard-city/main/apps/macos/install.sh | sh -s -- --uninstall
# curl does not set the quarantine flag; the xattr call below is a safety net for the ad-hoc signed (not notarized) app.
set -eu
REPO=matthxie/switchboard-city
APP=SwitchboardCity.app
BUNDLE_ID=com.matthxie.switchboard-city

if [ "${1:-}" = "--uninstall" ]; then
  osascript -e 'tell application id "com.matthxie.switchboard-city" to quit' >/dev/null 2>&1 || true
  sleep 1
  for dir in "$HOME/Applications" /Applications; do
    if [ -d "$dir/$APP" ]; then
      if [ -O "$dir/$APP" ]; then rm -rf "${dir:?}/$APP"; echo "removed $dir/$APP"
      else echo "left $dir/$APP (not owned by you)" >&2; fi
    fi
  done
  defaults delete "$BUNDLE_ID" >/dev/null 2>&1 || true
  exit 0
fi

[ "$(uname -s)" = Darwin ] || { echo "install.sh: macOS only" >&2; exit 1; }
TMP=$(mktemp -d "${TMPDIR:-/tmp}/sbc-install.XXXXXX")
trap 'rm -rf "$TMP"' EXIT INT TERM

TAG=$(curl -fsSL "https://api.github.com/repos/$REPO/releases/latest" | sed -n 's/.*"tag_name": *"\([^"]*\)".*/\1/p' | head -n 1)
[ -n "$TAG" ] || { echo "install.sh: no release found for $REPO" >&2; exit 1; }
VERSION=${TAG#v}
echo "downloading Switchboard City $VERSION"
curl -fSL --progress-bar -o "$TMP/app.zip" "https://github.com/$REPO/releases/download/$TAG/SwitchboardCity-$VERSION.zip"

mkdir -p "$TMP/x" "$HOME/Applications"
ditto -x -k "$TMP/app.zip" "$TMP/x"
[ -d "$TMP/x/$APP" ] || { echo "install.sh: $APP not in the zip" >&2; exit 1; }

osascript -e 'tell application id "com.matthxie.switchboard-city" to quit' >/dev/null 2>&1 || true
rm -rf "${HOME:?}/Applications/$APP"
mv "$TMP/x/$APP" "$HOME/Applications/$APP"
xattr -dr com.apple.quarantine "$HOME/Applications/$APP" 2>/dev/null || true
echo "installed $HOME/Applications/$APP"
open "$HOME/Applications/$APP"
