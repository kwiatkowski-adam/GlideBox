#!/bin/zsh
# Runs unit tests with a throwaway home folder: some of Orca's tests write to ~/.codex and ~/.orca.
cd "${0:A:h:h}" || exit 1
[[ -f ~/.glidebox/toolchain/activate.sh ]] && source ~/.glidebox/toolchain/activate.sh
for name in ${(k)parameters[(I)ORCA_*]}; do unset "$name"; done
export ORCA_BACKGROUND_LAUNCH=1
node config/scripts/native-build/node-addons/ensure-native-runtime.mjs --runtime=node > /dev/null || exit 2
export HOME="$(mktemp -d)"
node config/scripts/test-runtime/execution-policy/run-vitest.mjs run --config config/vitest.config.ts --maxWorkers=2 "${@:-glidebox/}"
