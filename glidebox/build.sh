#!/bin/zsh
# Builds dist/mac-arm64/GlideBox.app, free of a surrounding Orca session's variables.
cd "${0:A:h:h}" || exit 1
source ~/.glidebox/toolchain/activate.sh
for name in ${(k)parameters[(I)ORCA_*]}; do unset "$name"; done
export ORCA_BACKGROUND_LAUNCH=1
pnpm run build:desktop:assets || exit 2
pnpm run ensure:electron-runtime || exit 3
pnpm exec electron-builder --config config/electron-builder.config.cjs --dir --mac --arm64 || exit 4
codesign --verify --deep --strict dist/mac-arm64/GlideBox.app || exit 5
echo BUILD_OK
