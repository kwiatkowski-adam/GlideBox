#!/bin/zsh
# The README now shows the clips of glidebox.app (site-film.sh) as WebP. Running this puts the older films back.
# Films the README features in the real app and writes docs/assets/glidebox/<feature>.webp. Needs img2webp and ffmpeg.
# `-g git` films only the tests with that name. GLIDEBOX_README_SAMPLES=<folder> fills the file browser; SKIP_BUILD=1 reuses the last test build.
cd "${0:A:h:h}" || exit 1
frames="${GLIDEBOX_README:-$(mktemp -d)}"
GLIDEBOX_README="$frames" glidebox/e2e.sh tests/e2e/layout/glidebox-readme.spec.ts "$@" || exit 1
for film in "$frames"/*(/); do
  python3 - "$film" "docs/assets/glidebox/${film:t}.webp" <<'PY' || exit 1
import os, subprocess, sys, tempfile
film, out = sys.argv[1:]
names = sorted(n for n in os.listdir(film) if n.endswith('.png'))
small = tempfile.mkdtemp()
for n in names:
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', f'{film}/{n}', '-vf', 'scale=1040:-2:flags=lanczos', f'{small}/{n}'], check=True)
args = ['img2webp', '-loop', '0', '-lossy', '-q', '70', '-m', '4']
at = [int(n[:-4]) for n in names]
last = None
runs = []  # equal pictures become one longer frame
for i, n in enumerate(names):
    data = open(f'{small}/{n}', 'rb').read()
    length = (at[i + 1] - at[i]) if i + 1 < len(names) else 1200
    if data == last:
        runs[-1][1] += length
    else:
        runs.append([n, length])
    last = data
for n, length in runs:
    args += ['-d', str(length), f'{small}/{n}']
subprocess.run(args + ['-o', out], check=True)
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', f'{small}/{names[-1]}', '-q:v', '3', out[:-5] + '.poster.jpg'], check=True)
print(out, len(runs), 'frames', os.path.getsize(out) // 1024, 'KB', sum(l for _, l in runs) / 1000, 's')
PY
done
