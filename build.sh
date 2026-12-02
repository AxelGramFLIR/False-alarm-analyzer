#!/bin/bash
# Builds "False alarm analyzer.app" and installs it into /Applications
set -e

cd "$(dirname "$0")"
APP_NAME="False alarm analyzer"
BUILD_DIR="build"
APP="$BUILD_DIR/$APP_NAME.app"
# Single version source for both apps: electron/package.json
VERSION=$(sed -n 's/^  "version": "\(.*\)",/\1/p' electron/package.json | head -1)
VERSION=${VERSION:-0.0.0}
BUILD_NUMBER=$(git rev-list --count HEAD 2>/dev/null || echo 1)
echo "Building $APP_NAME $VERSION ($BUILD_NUMBER)"

rm -rf "$BUILD_DIR"
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources"

swiftc -O -parse-as-library -swift-version 5 \
    -target arm64-apple-macos13.0 \
    -o "$APP/Contents/MacOS/FalseAlarmAnalyser" \
    main.swift Localization.swift Guide.swift Evaluation.swift

cat > "$APP/Contents/Info.plist" << 'PLIST'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>CFBundleDevelopmentRegion</key>
    <string>en</string>
    <key>CFBundleLocalizations</key>
    <array>
        <string>en</string>
        <string>de</string>
        <string>fr</string>
    </array>
    <key>CFBundleIconFile</key>
    <string>AppIcon</string>
    <key>CFBundleExecutable</key>
    <string>FalseAlarmAnalyser</string>
    <key>CFBundleIdentifier</key>
    <string>com.axelgram.falsealarmanalyser</string>
    <key>CFBundleName</key>
    <string>False alarm analyzer</string>
    <key>CFBundleDisplayName</key>
    <string>False alarm analyzer</string>
    <key>CFBundlePackageType</key>
    <string>APPL</string>
    <key>CFBundleShortVersionString</key>
    <string>__VERSION__</string>
    <key>CFBundleVersion</key>
    <string>__BUILD__</string>
    <key>LSMinimumSystemVersion</key>
    <string>13.0</string>
    <key>NSHighResolutionCapable</key>
    <true/>
    <key>NSPrincipalClass</key>
    <string>NSApplication</string>
</dict>
</plist>
PLIST

sed -i '' -e "s/__VERSION__/$VERSION/" -e "s/__BUILD__/$BUILD_NUMBER/" "$APP/Contents/Info.plist"

# ffmpeg (from electron/node_modules/ffmpeg-static) remuxes FLUX AVI videos to MP4
FFMPEG=electron/node_modules/ffmpeg-static/ffmpeg
if [ -x "$FFMPEG" ]; then
    cp "$FFMPEG" "$APP/Contents/Resources/ffmpeg"
else
    echo "⚠️  ffmpeg not found ($FFMPEG) – run 'npm install' in electron/ to enable FLUX AVI conversion"
fi

[ -f AppIcon.icns ] || swift make_icon.swift
cp AppIcon.icns "$APP/Contents/Resources/AppIcon.icns"
# Empty .lproj folders let AppKit localize the standard menus (File, Edit, …)
for l in en de fr; do mkdir -p "$APP/Contents/Resources/$l.lproj"; done

codesign --force --deep -s - "$APP"

rm -rf "/Applications/$APP_NAME.app"
cp -R "$APP" "/Applications/"
touch "/Applications/$APP_NAME.app"
/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister -f "/Applications/$APP_NAME.app" 2>/dev/null || true
echo "✅ Installed: /Applications/$APP_NAME.app"
