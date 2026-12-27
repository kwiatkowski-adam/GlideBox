# Contributing to GlideBox

Thanks for helping. GlideBox is a small project, so open an [issue](https://github.com/kwiatkowski-adam/GlideBox/issues) before a large pull request, and say what you want to change.

Found a security problem? Do not open a public issue. Follow [SECURITY.md](SECURITY.md).

## Setup

A Mac with Apple silicon. Clone the repo and follow **Build it by hand, with your own tools** under [Install](../README.md#install) in the README. If you ran the one-line install before, the scripts in `glidebox/` find its tools by themselves.

## GlideBox Dev

`glidebox/install.sh` in a clone of the private `GlideBox-Dev` repo pulls its `main` and installs **GlideBox Dev**, a second app with a blue icon. It has its own settings (`~/.glidebox-dev`), data, `glidebox-dev://` links and command, so it runs beside GlideBox. `glidebox/dev.config.cjs` sets it apart and stops the build if a name is left shared.

## Rules

- **Every tab is equal.** A feature that works for one tab type only is wrong, unless the content forces it.
- **Every look detail is a setting**, and colours come from the theme.
- GlideBox's own code lives in folders named `glidebox`, such as `src/shared/glidebox`. Change Orca's files as little as you can, so updates from Orca still merge.
- Follow [AGENTS.md](../AGENTS.md), Orca's coding rules. They still apply.
- Run the tests before you push:

```sh
glidebox/test.sh <test files>    # unit tests
glidebox/e2e.sh                  # the app tests
pnpm run typecheck
```

## Pull requests

Keep them small and explain what changed and why. Show a screenshot or a short clip for anything you can see.
