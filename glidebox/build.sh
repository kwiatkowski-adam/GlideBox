#!/bin/zsh
# Builds dist/mac-arm64/GlideBox.app, free of a surrounding Orca session's variables.
# In a clone of GlideBox-Dev it builds GlideBox Dev.app, a second app with its own data.
# glidebox/install.sh also puts it in Applications.
cd "${0:A:h:h}" || exit 1
out="${1:-dist}"
app=GlideBox config=config/electron-builder.config.cjs
[[ "$(git remote get-url origin)" == *GlideBox-Dev* ]] && app="GlideBox Dev" config=glidebox/dev.config.cjs
[[ -f ~/.glidebox/toolchain/activate.sh ]] && source ~/.glidebox/toolchain/activate.sh
for name in ${(k)parameters[(I)ORCA_*]}; do unset "$name"; done
export ORCA_BACKGROUND_LAUNCH=1
pnpm run build:desktop:assets || exit 2
pnpm run ensure:electron-runtime || exit 3
pnpm exec electron-builder --config $config --dir --mac --arm64 "-c.directories.output=$out" || exit 4
codesign --verify --deep --strict "$out/mac-arm64/$app.app" || exit 5
echo BUILD_OK
