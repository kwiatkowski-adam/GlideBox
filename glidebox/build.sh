#!/bin/zsh
# Builds dist/mac-arm64/GlideBox.app, free of a surrounding Orca session's variables.
# While GlideBox is open, build beside it: glidebox/build.sh dist/next
cd "${0:A:h:h}" || exit 1
out="${1:-dist}"
source ~/.glidebox/toolchain/activate.sh
for name in ${(k)parameters[(I)ORCA_*]}; do unset "$name"; done
export ORCA_BACKGROUND_LAUNCH=1
glidebox/spf/build.sh || exit 6
pnpm run build:desktop:assets || exit 2
pnpm run ensure:electron-runtime || exit 3
pnpm exec electron-builder --config config/electron-builder.config.cjs --dir --mac --arm64 "-c.directories.output=$out" || exit 4
codesign --verify --deep --strict "$out/mac-arm64/GlideBox.app" || exit 5
echo BUILD_OK
