# The file browser

A tab type that browses, opens, previews and tidies files, so nothing needs another app. It has the keys of superfile (`spf`), the look of the rest of GlideBox, and works fully by keyboard or by mouse.

Open one from the `+` menu of any split, the chooser of an empty split, "New tab in split", or a shortcut you set. It starts in the workspace's folder and can be split, moved and dragged like any tab.

## Views

| Key | View    | Good for                                                                        |
| --- | ------- | ------------------------------------------------------------------------------- |
| `1` | List    | Names, dates and sizes. Click a heading to sort                                 |
| `2` | Columns | Walking through folders: the ones above stay in sight, like `spf`               |
| `3` | Gallery | Pictures, videos, documents. Tiles show the content; the slider sets their size |

The three buttons in its top bar do the same. Each tab keeps its own view, folder, sorting and highlighted file, also after a restart. New tabs start in the view set in Settings, or pick "Start new ones in this view" in the options menu (`o`).

In a narrow split the preview moves below the list and places disappear.

## Keys

`?` shows all of them in the app. The important ones:

| Keys                      | Does                                                                |
| ------------------------- | ------------------------------------------------------------------- |
| arrows or `h` `j` `k` `l` | Move; `Right` opens, `Left` goes up. In Gallery they walk the tiles |
| `Enter`                   | Folder: go in. File: open it in its own split, the list keeps focus |
| `Backspace`               | The folder above                                                    |
| `Space`                   | The menu below                                                      |
| `/`                       | Search this folder; `Esc` clears it                                 |
| `f`                       | Preview on or off. In Gallery: the whole preview                    |
| `Ctrl+N`, `Ctrl+Shift+N`  | New file (end with `/` for a folder), new folder                    |
| `Ctrl+R`                  | Rename                                                              |
| `Cmd` or `Ctrl` + `C X V` | Copy, cut, paste. Files copied in Finder can be pasted too          |
| `Cmd+Backspace`, `Ctrl+D` | Move to the macOS Trash                                             |
| `Shift` + arrow, `v`, `A` | Select a range, select mode, select all                             |
| `.` `s` `o` `R` `P`       | Hidden files, places, options, reverse the order, pin the folder    |

## Mouse

Click highlights, double-click opens (Settings can make it one click). `Cmd`-click and `Shift`-click select several. Right-click has every action. Drag files onto a folder, the path or a place to move them, with `Alt` to copy. They can also be dragged into a terminal or chat, and from Finder into a folder. Drag the lines between columns, places and preview; double-click one for its default size.

Nothing is ever overwritten: a second file with the same name becomes "name copy".

## The menu

`Space` in the file browser, and a right-click on a file tab, on a file in the side panel or on a file link in a terminal or chat. In the `Space` menu, `1`, `2` and `3` pick a row.

1. **Preview in GlideBox.** Opens the file in a split. A folder opens in the file browser.
2. **Refer to agent.** Lists the Claude agents of this workspace and "New agent". The path goes into the prompt and is not sent. Paths with spaces get quotes.
3. **Open in finder.** The built-in one, never macOS's Finder. From inside the file browser it opens a second file browser tab there; from elsewhere it uses the one already open in the workspace.

## What can be previewed

Code, text, markdown, images, PDF, sound and video as Orca shows them. For the rest GlideBox asks macOS for a still picture: PSD, Word, ProRes and whatever else Quick Look can draw. ProRes and DNxHR play their sound under that still, because Chromium has no decoder for the picture. Without a picture it says so and offers the file's own app.

## Look

Every colour comes from the app theme, so light, dark, plugin themes and your own colours apply at once. Each colour and size can also be set for the file browser alone: Settings, "File browser look", or `SETTINGS.md`.

## How it is built

- The tab is a terminal tab whose shell is `glidebox-files` or `glidebox-files:/path`. Splits, dragging, saving and restoring come from that for free. `TerminalOverlaySlot.tsx` draws the file browser in it instead of a terminal, so no program ever runs.
- What each tab shows is kept in the window's `localStorage` under `glidebox.fileBrowsers`.
- A folder on screen is read again every 1.2 seconds (6 for very big ones); the main process answers nothing when it is unchanged. Closing a folder watcher can block the main process for seconds on macOS, so there is none.
- Every option is one entry in `src/shared/glidebox/file-browser-options.ts`. Sizes and colours become CSS variables there, which `file-browser.css` uses with the theme's as fallback. Never put a fixed colour in that file.
- Keys are one table, `file-browser-keys.ts`; it also fills the `?` window.

| Where (`src/renderer/src/glidebox/files/`)                         | What                                                       |
| ------------------------------------------------------------------ | ---------------------------------------------------------- |
| `FileBrowser.tsx`, `file-browser.css`                              | The whole tab: what goes where at which width              |
| `FileViews.tsx`, `FileRow.tsx`, `FileThumbnail.tsx`                | The three views, rows and tiles                            |
| `FileToolbar.tsx`, `FilePlaces.tsx`, `FilePreviewPane.tsx`         | Top bar and options, places, preview                       |
| `file-browser-state.ts`                                            | What each tab shows, and the folders that are read         |
| `file-browser-commands.ts`, `file-operations.ts`                   | What every key, button and menu row does                   |
| `use-file-browser-mouse.ts`                                        | Clicking, dragging and dropping                            |
| `file-browser-tabs.ts`, `file-list-focus.ts`                       | Opens file browsers and files, and keeps focus in the list |
| `file-actions.ts`, `FileActionsMenuHost.tsx`                       | The menu, everywhere it appears                            |
| `BinaryFileView.tsx`, `QuickLookPicture.tsx`                       | Files without a viewer                                     |
| `src/main/glidebox/file-browser-folders.ts`, `file-browser-ipc.ts` | Reading folders, creating, renaming, moving, the Trash     |
| `src/main/glidebox/quick-look.ts`                                  | Still pictures and tiles                                   |

Learned the hard way:

- Electron's own thumbnails squeeze every picture into a square, so `qlmanage` draws them. It waits forever on a file it cannot draw, so a quick check runs first and it is stopped after 5 seconds.
- Counting the items of the home folder, `/Volumes` or `~/Library` makes macOS ask for permissions, so those are not counted.
- Menus and dialogs are drawn elsewhere on the page, but React still sends their keys and clicks through the file browser. Its handlers check that the target is really inside it.
- The list does not exist yet when a new tab is given the keyboard. `file-list-focus.ts` remembers that and hands it over when the list appears.
- Orca only types into a terminal that really runs an agent. A test needs a program named `claude`, not a shell.
- In hidden test windows every terminal turns blank in screenshots after about 30 to 50 seconds. Its text is still there.
