#!/bin/zsh
# Films the clips on glidebox.app in the real app, 60 pictures a second, and writes <folder>/<clip>-60.mp4, a smaller
# <clip>-60-s.mp4 for phones and <clip>-60.jpg. Needs ffmpeg.
#   glidebox/site-film.sh <folder> [-g <test>]    SKIP_BUILD=1 reuses the last test build,
#   GLIDEBOX_README_SAMPLES=<folder> fills the file browser.
out="${1:?Say where the videos go}"
mkdir -p "$out" && out="${out:A}"
shift
cd "${0:A:h:h}" || exit 1
raw="$(mktemp -d)"
GLIDEBOX_FILM="$raw" glidebox/e2e.sh tests/e2e/layout/glidebox-site-film.spec.ts "$@" || exit 1
encode() {
  ffmpeg -v error -y -i "$1" -vf "scale=$2:-2:flags=lanczos,format=yuv420p" -c:v libx264 -preset veryslow -crf "$3" -g 120 \
    -colorspace bt709 -color_primaries bt709 -color_trc bt709 -color_range tv -movflags +faststart -an "$4"
}
for film in "$raw"/*.mp4; do
  name="${film:t:r}-60"
  encode "$film" 1760 21 "$out/$name.mp4" &
  encode "$film" 1040 23 "$out/$name-s.mp4" &
  ffmpeg -v error -y -i "$film" -frames:v 1 -vf 'scale=1760:-2:flags=lanczos' -q:v 4 "$out/$name.jpg"
  wait
done
rm -r "$raw"
