#!/bin/zsh
# Builds GlideBox and puts it in /Applications. A clone of GlideBox-Dev installs GlideBox Dev there, from the newest
# main of that repo, and never touches GlideBox.app.
cd "${0:A:h:h}" || exit 1
name=GlideBox
if [[ "$(git remote get-url origin)" == *GlideBox-Dev* ]]; then
  name="GlideBox Dev"
  [[ "$(git branch --show-current)" == main ]] && { git pull --ff-only origin main || exit 1 }
fi
app="/Applications/$name.app"
if pgrep -aqf "^$app/Contents/MacOS/$name"; then
  echo "Quit $name first." >&2
  exit 1
fi
glidebox/build.sh || exit $?
rm -rf "$app" && mv "dist/mac-arm64/$name.app" "$app" && rm -rf dist || exit 6
echo "Installed $app"
