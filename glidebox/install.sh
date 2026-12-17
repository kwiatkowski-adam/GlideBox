#!/bin/zsh
# Builds GlideBox and puts it in /Applications, the only copy of the app on this Mac.
cd "${0:A:h:h}" || exit 1
app=/Applications/GlideBox.app
if pgrep -qf "^$app/Contents/MacOS/GlideBox"; then
  echo "Quit GlideBox first." >&2
  exit 1
fi
glidebox/build.sh || exit $?
rm -rf "$app" && mv dist/mac-arm64/GlideBox.app "$app" && rm -rf dist || exit 6
echo "Installed $app"
