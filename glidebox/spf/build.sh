#!/bin/bash
# Builds GlideBox's copy of superfile (spf) into resources/glidebox/bin/glidebox-spf.
# Source and Go compiler are pinned and stay in .build/spf; nothing is installed on the system.
# To move to a newer spf: change TAG and COMMIT, run this, fix glidebox.patch where it no longer applies.
set -euo pipefail
cd "$(dirname "$0")/../.."
TAG=v1.6.1
COMMIT=0352cc5a6637aa24c7a940018044e0a1a11992b1
GO=go1.26.12.darwin-arm64.tar.gz
GO_SHA=8b4ad658d0e26c675a8ea1577dd19720e0abaa71d1b74745fb780e271889674d

out="$PWD/resources/glidebox/bin/glidebox-spf"
patch="$PWD/glidebox/spf/glidebox.patch"
stamp="$(cat "$0" "$patch" | shasum -a 256 | cut -d' ' -f1)"
if [[ -x "$out" && "$(cat "$out.stamp" 2>/dev/null)" == "$stamp" ]]; then
  exit 0
fi

mkdir -p .build/spf "$(dirname "$out")"
cd .build/spf
if [[ ! -x go/bin/go ]]; then
  curl -fsSLO "https://go.dev/dl/$GO"
  echo "$GO_SHA  $GO" | shasum -a 256 -c -
  tar xzf "$GO"
fi
[[ -d superfile ]] || git clone -q --depth 1 --branch "$TAG" https://github.com/yorukot/superfile.git superfile
work="$(mktemp -d "$PWD/work.XXXXXX")"
git -C superfile archive "$COMMIT" | tar x -C "$work"
(cd "$work" && patch -sp1 < "$patch" && GOPATH="$PWD/../gopath" GOFLAGS=-buildvcs=false GOTOOLCHAIN=local ../go/bin/go build -trimpath -ldflags='-s -w' -o "$out" .)
find "$work" -delete
echo "$stamp" > "$out.stamp"
echo "SPF_OK $out"
