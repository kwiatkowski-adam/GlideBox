#!/bin/zsh
# Runs the split and layout tests in a hidden app with its own home folder. SKIP_BUILD=1 reuses the last build;
# GLIDEBOX_SHOTS=<folder> saves screenshots.
cd "${0:A:h:h}" || exit 1
[[ -f ~/.glidebox/toolchain/activate.sh ]] && source ~/.glidebox/toolchain/activate.sh
for name in ${(k)parameters[(I)ORCA_*]}; do unset "$name"; done
export ORCA_BACKGROUND_LAUNCH=1
pnpm run ensure:electron-runtime > /dev/null || exit 3
npx playwright test "${@:-tests/e2e/layout/glidebox-}" --config tests/playwright.config.ts --project electron-headless --workers=1 --retries=0
