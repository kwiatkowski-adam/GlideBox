# The file browser

A tab type that browses, opens and previews files, so nothing needs another app. It is the real superfile (`spf`), built into GlideBox with a small patch, inside a frame with a path bar, buttons and a large live preview. Nobody has to install `spf`.

Open one from the `+` menu of any split, the chooser of an empty split, "New tab in split", or a shortcut you set. It starts in the workspace's folder and can be split, moved and dragged like any tab.

## Keys

| Keys                     | Does                                                                |
| ------------------------ | ------------------------------------------------------------------- |
| `Up` / `Down`            | Move through the list; the preview follows                          |
| `Enter`                  | Folder: go in. File: open it in its own split, the list keeps focus |
| `Space`                  | The menu below                                                      |
| `f`                      | Hide or show the preview                                            |
| everything else          | As in `spf`; your own `spf` settings are used when you have them    |
| click a step in the path | Go to that folder                                                   |

## The menu

`Space` in the file browser, and a right-click on a file tab, on a file in the side panel or on a file link in a terminal or chat. In the `Space` menu, `1`, `2` and `3` pick a row.

1. **Preview in GlideBox.** Opens the file in a split. A folder opens in the file browser.
2. **Refer to agent.** Lists the Claude agents of this workspace and "New agent". The path goes into the prompt and is not sent. Paths with spaces get quotes.
3. **Open in finder.** The built-in one, never macOS's Finder. From inside the file browser it opens a second file browser tab there; from elsewhere it uses the one already open in the workspace.

## What can be previewed

Code, text, markdown, images, PDF, sound and video as Orca shows them. For the rest GlideBox asks macOS for a still picture: PSD, Word, ProRes and whatever else Quick Look can draw. ProRes and DNxHR play their sound under that still, because Chromium has no decoder for the picture. Without a picture it says so and offers the file's own app.

Settings are in `SETTINGS.md`, group "File browser".

## How it is built

- The tab is a terminal tab whose shell is `glidebox-files` or `glidebox-files:/path`. Splits, dragging, saving and restoring come from that for free. The main process starts the bundled program instead of a shell (`file-browser-program.ts`).
- `spf` tells GlideBox what happens through an escape code, OSC 7717, with base64 JSON. GlideBox tells `spf` where to go by a paste that starts with `glidebox:`. Both ends are in `src/shared/glidebox/file-browser.ts` and in the patch.
- `spf/build.sh` downloads the exact superfile and Go versions, checks Go's checksum, applies `spf/glidebox.patch` and writes `resources/glidebox/bin/glidebox-spf`. `glidebox/build.sh` and `glidebox/e2e.sh` run it first; it does nothing when nothing changed. Only Apple Silicon Macs for now.
- To change the patch: edit in `.build/spf/superfile`, write its `git diff` to `spf/glidebox.patch`, run `spf/build.sh`.
- superfile is MIT licensed; `spf/LICENSE-superfile` ships in the app.

| Where (`src/renderer/src/glidebox/files/`)   | What                                                       |
| -------------------------------------------- | ---------------------------------------------------------- |
| `FileBrowserFrame.tsx`, `FilePreview.tsx`    | Path bar, buttons, preview and its divider                 |
| `file-browser-tabs.ts`                       | Opens file browsers and files, and keeps focus in the list |
| `file-browser-osc.ts`                        | Acts on what `spf` reports                                 |
| `file-actions.ts`, `FileActionsMenuHost.tsx` | The menu, everywhere it appears                            |
| `BinaryFileView.tsx`, `QuickLookPicture.tsx` | Files without a viewer                                     |
| `src/main/glidebox/quick-look.ts`            | The still pictures                                         |

Learned the hard way:

- Electron's own thumbnails squeeze every picture into a square, so `qlmanage` draws them. It waits forever on a file it cannot draw, so a quick check runs first and it is stopped after 5 seconds.
- Orca only types into a terminal that really runs an agent. A test needs a program named `claude`, not a shell.
- In hidden test windows every terminal turns blank in screenshots after about 30 to 50 seconds, plain ones too. Its text is still there; it is not a file browser bug.
