#!/bin/bash
# After `tauri build --target universal-apple-darwin --bundles app`: checks the app, starts it once with a picture of the
# screen, and packs it in out/ as <Product>_<version>_universal.app.tar.gz (for the launcher) and .dmg (by hand).
# Usage: tools/mac/pack.sh <app> <product>
set -euo pipefail
app="$1"; product="$2"
version=$(node -p "require('./apps/$app/package.json').version")
bundle="target/universal-apple-darwin/release/bundle/macos/$product.app"
base="out/${product// /.}_${version}_universal"
mkdir -p out/pictures

echo "== Checks"
exe="$bundle/Contents/MacOS/$(/usr/libexec/PlistBuddy -c 'Print CFBundleExecutable' "$bundle/Contents/Info.plist")"
archs=$(lipo -archs "$exe"); echo "Processors: $archs"
[[ "$archs" == *arm64* && "$archs" == *x86_64* ]]
[[ "$(/usr/libexec/PlistBuddy -c 'Print CFBundleShortVersionString' "$bundle/Contents/Info.plist")" == "$version" ]]
test -s "$bundle/Contents/Resources/licenses/third-party.txt"
codesign --verify --deep --strict --verbose=2 "$bundle"
codesign -dv "$bundle" 2>&1 | grep -E "Identifier|Signature|Sealed"

echo "== First start"
open -n "$bundle"
sleep 12
pid=$(pgrep -f "$product.app/Contents/MacOS" | head -1 || true)
screencapture -x "out/pictures/$app.png" || true
if [[ -z "$pid" ]]; then
  echo "The app did not stay open"; ls -la ~/Library/Logs/DiagnosticReports || true
  head -60 ~/Library/Logs/DiagnosticReports/*.ips 2>/dev/null || true
  exit 1
fi
echo "Running (process $pid)"; kill "$pid"; sleep 2

echo "== Archive for the launcher"
COPYFILE_DISABLE=1 tar -czf "$base.app.tar.gz" -C "$(dirname "$bundle")" "$product.app"
check=$(mktemp -d); tar -xzf "$base.app.tar.gz" -C "$check"
codesign --verify --deep --strict "$check/$product.app"

echo "== Disk image"
python3 -m venv /tmp/dmgenv && /tmp/dmgenv/bin/pip install -q dmgbuild==2.0.0
/tmp/dmgenv/bin/dmgbuild -s tools/mac/dmg.py -D app="$bundle" "$product" "$base.dmg"
hdiutil verify "$base.dmg"
mount=$(mktemp -d); hdiutil attach -nobrowse -readonly -mountpoint "$mount" "$base.dmg" >/dev/null
codesign --verify --deep --strict "$mount/$product.app"; ls -la "$mount"; hdiutil detach "$mount" >/dev/null
ls -la out
