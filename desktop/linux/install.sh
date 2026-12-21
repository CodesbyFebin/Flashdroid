#!/usr/bin/env bash
# Installs FLASHDROID for the current user: app-menu entry + icon.
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DEST="${FLASHDROID_PREFIX:-$HOME/.local/share/flashdroid}"
BIN="$HOME/.local/bin"
APPS="$HOME/.local/share/applications"
ICONS="$HOME/.local/share/icons/hicolor/256x256/apps"

echo "installing to $DEST"
mkdir -p "$DEST" "$BIN" "$APPS" "$ICONS"
cp -r "$HERE/app" "$DEST/"
cp -r "$HERE/icons" "$DEST/"
cp "$HERE/launch.sh" "$DEST/launch.sh"
chmod +x "$DEST/launch.sh"
cp "$HERE/icons/icon-256.png" "$ICONS/flashdroid.png"
ln -sf "$DEST/launch.sh" "$BIN/flashdroid"

sed "s#/opt/flashdroid#$DEST#g" "$HERE/Flashdroid.desktop" > "$APPS/flashdroid.desktop"
update-desktop-database "$APPS" 2>/dev/null || true
gtk-update-icon-cache -f -t "$HOME/.local/share/icons/hicolor" 2>/dev/null || true

echo "done — run 'flashdroid' from a terminal or find FLASHDROID in your app menu."
echo "uninstall: rm -rf $DEST $BIN/flashdroid $APPS/flashdroid.desktop $ICONS/flashdroid.png"
