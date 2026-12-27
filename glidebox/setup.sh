#!/bin/zsh
# Installs GlideBox on a Mac that has nothing yet, or updates it. Paste this in Terminal:
#   /bin/zsh -c "$(curl -fsSL https://raw.githubusercontent.com/kwiatkowski-adam/GlideBox/main/glidebox/setup.sh)"
# Tools go to ~/.glidebox/toolchain and the source to ~/.glidebox/source. It uses no sudo and leaves your shell,
# Homebrew, Node and Rust alone. GLIDEBOX_SETUP_BUILD_ONLY=1 stops before Applications is touched.
set -o pipefail
home="$HOME/.glidebox" repo=https://github.com/kwiatkowski-adam/GlideBox.git
tools="$home/toolchain" src="$home/source" log="$home/setup.log"
app=/Applications/GlideBox.app

say() { print -rl -- "$@" }
stop() { say "" "$@" >&2; exit 1 }
# Runs one step with its output in the log, and shows the end of the log when it fails.
step() {
  local title="$1" began=$SECONDS; shift
  say "  $title"
  if ! "$@" >>"$log" 2>&1 </dev/null; then
    tail -n 30 "$log" >&2
    stop "Stopped at: $title" "Full log: $log" "Run the same command to try again. It continues where it can."
  fi
  say "    done in $((SECONDS - began)) s"
}
# download <url> <file> <sha256>
download() {
  curl -fsSL --retry 3 -o "$2" "$1" && print -r -- "$3  $2" | shasum -a 256 -c -
}

[[ "$(uname -s)" == Darwin ]] || stop "GlideBox runs on macOS only."
[[ "$(uname -m)" == arm64 ]] || stop "GlideBox needs a Mac with Apple silicon (M1 or newer)." \
  "If you have one, Terminal runs in Rosetta: turn that off in its Get Info window and try again."
if [[ -z "$GLIDEBOX_SETUP_BUILD_ONLY" ]]; then
  [[ -w /Applications ]] || stop "This account cannot write to Applications. Use an administrator account."
  pgrep -qf "^$app/Contents/MacOS/GlideBox" && stop "GlideBox is open. Quit it, then run this again."
fi
mkdir -p "$tools" && : >"$log" || exit 1
free=$(df -g "$HOME" | awk 'NR == 2 { print $4 }')
((free >= 10)) || stop "GlideBox needs 10 GB of free space to build. This Mac has $free GB."

say "" "Installing GlideBox. You can keep using your Mac meanwhile, but leave the lid open." ""

if ! xcode-select -p >/dev/null 2>&1; then
  say "  Apple's command line tools" "    A window opened. Click Install there. This continues by itself."
  xcode-select --install >/dev/null 2>&1
  until xcode-select -p >/dev/null 2>&1; do sleep 5; done
fi
swift="$(xcrun swift --version 2>&1)" || stop "Apple's command line tools do not start:" "$swift"
[[ "$swift" =~ 'Swift version ([0-9]+)' ]] && ((match[1] >= 6)) ||
  stop "Apple's command line tools are too old. Update them in System Settings > General > Software Update."

# A surrounding GlideBox or Orca terminal must not steer the build.
for name in ${(k)parameters[(I)ORCA_*]}; do unset "$name"; done

if [[ ! -f "$tools/activate.sh" ]]; then
  cat >"$tools/activate.sh" <<END
export RUSTUP_HOME="$tools/rustup" CARGO_HOME="$tools/cargo"
export PATH="$tools/node/bin:$tools/pnpm/node_modules/.bin:$tools/cargo/bin:\$PATH"
END
fi
source "$tools/activate.sh"

get_node() {
  local from=https://nodejs.org/dist/latest-v24.x sum file
  curl -fsSL --retry 3 "$from/SHASUMS256.txt" | grep 'darwin-arm64\.tar\.gz$' | read -r sum file || return 1
  download "$from/$file" "$tools/node.tar.gz" "$sum" || return 1
  rm -rf "$tools/node" && mkdir "$tools/node" &&
    tar -xzf "$tools/node.tar.gz" -C "$tools/node" --strip-components 1 && rm "$tools/node.tar.gz"
}
get_rust() {
  local from=https://static.rust-lang.org/rustup/dist/aarch64-apple-darwin/rustup-init sum rest
  curl -fsSL --retry 3 "$from.sha256" | read -r sum rest || return 1
  download "$from" "$tools/rustup-init" "$sum" && chmod +x "$tools/rustup-init" &&
    "$tools/rustup-init" -y --no-modify-path --profile minimal --default-toolchain stable && rm "$tools/rustup-init"
}
get_source() {
  if [[ -d "$src/.git" ]]; then
    git -C "$src" fetch --depth 1 origin main && git -C "$src" checkout --detach FETCH_HEAD
  else
    git clone --depth 1 "$repo" "$src"
  fi
}
get_pnpm() {
  local wanted="$(node -p "require('$src/package.json').packageManager.split('+')[0]")" || return 1
  [[ "pnpm@$("$tools/pnpm/node_modules/.bin/pnpm" --version 2>/dev/null)" == "$wanted" ]] ||
    npm install --prefix "$tools/pnpm" --no-audit --no-fund "$wanted"
}
get_packages() { pnpm install --frozen-lockfile && pnpm -C mobile install --frozen-lockfile }

[[ "$("$tools/node/bin/node" --version 2>/dev/null)" == v24.* ]] || step "Node 24" get_node
"$tools/cargo/bin/cargo" --version >/dev/null 2>&1 || step "Rust" get_rust
step "GlideBox's source" get_source
cd "$src" || exit 1
step "pnpm" get_pnpm
step "Packages" get_packages
step "Mac helpers" pnpm run build:native
if [[ -n "$GLIDEBOX_SETUP_BUILD_ONLY" ]]; then
  step "The app (the longest step)" glidebox/build.sh
  say "" "Built $src/dist/mac-arm64/GlideBox.app"
  exit
fi
step "The app (the longest step)" glidebox/install.sh
say "" "GlideBox is in Applications. Run the same command later to update it."
open "$app"
