#!/bin/bash
# Wraps Flashdroid.command into a proper Flashdroid.app bundle (macOS only).
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
APP="$HERE/Flashdroid.app"
rm -rf "$APP"
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources"
cp "$HERE/Flashdroid.command" "$APP/Contents/MacOS/Flashdroid"
chmod +x "$APP/Contents/MacOS/Flashdroid"
cp -r "$HERE/app" "$APP/Contents/Resources/app"
cp "$HERE/icons/flashdroid.icns" "$APP/Contents/Resources/flashdroid.icns"
cat > "$APP/Contents/Info.plist" <<'PLIST'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>CFBundleName</key><string>FLASHDROID</string>
  <key>CFBundleDisplayName</key><string>FLASHDROID</string>
  <key>CFBundleIdentifier</key><string>io.github.codesbyfebin.flashdroid</string>
  <key>CFBundleVersion</key><string>4.1.0</string>
  <key>CFBundleShortVersionString</key><string>4.1.0</string>
  <key>CFBundleExecutable</key><string>Flashdroid</string>
  <key>CFBundleIconFile</key><string>flashdroid</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>LSMinimumSystemVersion</key><string>10.15</string>
  <key>NSHighResolutionCapable</key><true/>
</dict></plist>
PLIST
# the launcher inside the bundle looks for app/ next to itself
sed -i '' 's#APP="$HERE/app"#APP="$HERE/../Resources/app"#' "$APP/Contents/MacOS/Flashdroid" 2>/dev/null || \
  sed -i 's#APP="$HERE/app"#APP="$HERE/../Resources/app"#' "$APP/Contents/MacOS/Flashdroid"
echo "built $APP"
echo "First launch: right-click → Open (unsigned bundle), or: xattr -dr com.apple.quarantine $APP"
