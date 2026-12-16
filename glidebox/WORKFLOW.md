# Build, test, update

## Tools

Node 24, pnpm, Bun and Rust live in `~/.glidebox/toolchain`, apart from the system versions. Turn them on with:

```sh
source ~/.glidebox/toolchain/activate.sh
```

On a new machine, the first build also needs `pnpm install`, `pnpm -C mobile install --frozen-lockfile` and `pnpm run build:native`.

## Build the app

```sh
glidebox/build.sh
```

It ends with `BUILD_OK` and writes `dist/mac-arm64/GlideBox.app`. Do not build over a GlideBox that is open: use `glidebox/build.sh dist/next`, quit GlideBox, then swap the app. Quit it before replacing a copy in Applications too. The file browser's program is built first, see [FILES.md](FILES.md). The app is signed only for this Mac, so macOS may ask for permissions again after a rebuild.

## Test

```sh
glidebox/e2e.sh                  # splits, drag, settings, restart; hidden window, throwaway home folder
SKIP_BUILD=1 glidebox/e2e.sh     # the same on the last build
pnpm run typecheck
glidebox/test.sh <test files>      # unit tests; without files, GlideBox's own
node_modules/.bin/oxfmt <files> && node_modules/.bin/oxlint <files>
pnpm check:changed               # once, right before a push
```

- Run unit tests only through `glidebox/test.sh`. Some of Orca's tests write to the real `~/.codex` and `~/.orca` otherwise.
- Never run plain `tsc`.
- Rebuild after changing app code, or the layout tests check the old app.
- Run test apps hidden (`ORCA_BACKGROUND_LAUNCH=1`) and with their own home folder, so they never touch real settings. The scripts do this.
- If the shell runs inside Orca, its `ORCA_*` variables leak in. The scripts remove them.
- Never run `asar extract-file` in the repo root: it overwrites `package.json`.
- Seven Orca test files that need its updater or telemetry are left out in `config/vitest.config.ts`, because both are off here.

## Take updates from Orca

Every few weeks, on a branch, with Claude:

1. `git fetch upstream`, then `git switch -c merge-orca-<date>` from the main GlideBox branch.
2. `git merge upstream/main`. Conflicts are most likely in `components/tab-group/`, `components/tab-bar/`, `shared/keybindings/definitions*.ts` and the app identity files.
3. Keep Orca's new version and put GlideBox's small hook back in. `ARCHITECTURE.md` says what each hook is for.
4. Search the new Orca code for update addresses, telemetry and names: `git grep -n "stablyai/orca/releases\|com.stablyai"`. Updates must stay off.
5. Look for new features that open tabs in a fixed place or for one tab type only. They break the core rule.
6. Type check, `glidebox/e2e.sh`, build, try the app. Merge the branch only when all pass.

## Repo

`origin` is the private repo `kwiatkowski-adam/GlideBox` with GitHub Actions turned off. Its `main` is GlideBox, and changes are pushed straight to `main` until the app goes public. Then there will be one repo to download from and one for testing. `upstream` is Orca and cannot be pushed to. Orca ignores `docs/`, so a new file there needs `git add -f`.
