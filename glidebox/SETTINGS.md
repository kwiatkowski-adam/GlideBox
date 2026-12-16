# Settings file and shortcuts

Everything below is in **Settings > Layout & Look**, and in one file: `~/.glidebox/glidebox.json`. Saving the file changes the open app at once. If the file has a mistake, the app keeps the last good look, lists the problem on that page and refuses to write over the file.

`~/.glidebox/glidebox.schema.json` is written by the app. It lists every option with its range, so an editor or Claude can check the file. Only write the options that should differ; an empty file means stock Orca.

```json
{
  "$schema": "./glidebox.schema.json",
  "splits.gap": 10,
  "splits.radius": 10,
  "splits.focusColor": "#5fd7ff",
  "tabBar.side": "left",
  "open.markdown": "right",
  "colors": { "--background": "#0d0d0d" },
  "colors.light": { "--background": "#fdf6e3" },
  "orca": { "terminalFontSize": 13 },
  "css": ".tab-group-canvas { box-shadow: none; }"
}
```

## Options

### Splits

| Key                   | What                                                                             | Values         | Default      |
| --------------------- | -------------------------------------------------------------------------------- | -------------- | ------------ |
| `splits.gap`          | Gap between splits                                                               | 0–64 px        | `1`          |
| `splits.padding`      | Space around the workspace                                                       | 0–64 px        | `0`          |
| `splits.dividerWidth` | Divider line thickness. Never wider than the gap. 0 hides the line.              | 0–16 px        | `1`          |
| `splits.dividerColor` | Divider line colour                                                              | any CSS colour | theme / Orca |
| `splits.gapColor`     | Colour behind the splits                                                         | any CSS colour | theme / Orca |
| `splits.radius`       | Corner radius                                                                    | 0–40 px        | `0`          |
| `splits.borderWidth`  | Border thickness                                                                 | 0–12 px        | `0`          |
| `splits.borderColor`  | Border colour                                                                    | any CSS colour | theme / Orca |
| `splits.focusColor`   | Border colour of the focused split                                               | any CSS colour | theme / Orca |
| `splits.dimUnfocused` | Dim splits that are not focused                                                  | 0–80 %         | `0`          |
| `splits.minSize`      | Smallest split size. Share of its parent a split keeps while you drag a divider. | 2–45 %         | `15`         |
| `splits.resizeStep`   | Keyboard resize step                                                             | 1–25 %         | `5`          |

### Dragging tabs

| Key              | What                                                                                                                                        | Values                        | Default  |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------- | -------- |
| `drag.animation` | `highlight`: only the box glides. `splits`: the splits also slide to their new places after a drop. `live`: they move aside while you drag. | `highlight`, `splits`, `live` | `splits` |
| `drag.color`     | Highlight colour                                                                                                                            | any CSS colour                | blue     |
| `drag.edgeSize`  | Size at the workspace edge                                                                                                                  | 10–80 %                       | `33`     |

With "Reduce motion" on in macOS, the box appears without gliding and the splits do not slide.

### When an agent needs you

A ring around the split whose agent finished, asks a question or waits for a permission. It goes away when you click, type in or move to that split. The settings page shows both rings as they look now.

| Key                    | What                                                                                                           | Values                           | Default            |
| ---------------------- | -------------------------------------------------------------------------------------------------------------- | -------------------------------- | ------------------ |
| `attention.show`       | When a ring appears                                                                                            | `both`, `input`, `done`, `off`   | `both`             |
| `attention.focused`    | Also around the split you are in. Without it, that split only gets a ring while GlideBox is in the background. | `true`, `false`                  | `false`            |
| `attention.doneColor`  | Colour when finished                                                                                           | any CSS colour                   | blue               |
| `attention.inputColor` | Colour when it needs your input                                                                                | any CSS colour                   | amber              |
| `attention.width`      | Border thickness, 0 hides it                                                                                   | 0–24 px                          | `3`                |
| `attention.opacity`    | Border opacity                                                                                                 | 5–100 %                          | `100`              |
| `attention.glow`       | How far the light reaches into the split                                                                       | 0–200 px                         | `12`               |
| `attention.fill`       | Tint over the whole split                                                                                      | 0–90 %                           | `0`                |
| `attention.fillColor`  | Colour of that tint                                                                                            | any CSS colour                   | same as the border |
| `attention.pulse`      | What pulses. Pulsing the fill uses a strength of 18 unless you set one.                                        | `none`, `border`, `fill`, `both` | `none`             |
| `attention.pulseSpeed` | Length of one pulse                                                                                            | 0.4–10 s                         | `2`                |
| `attention.pulseFor`   | `always`: until you go there. `short`: three times, then it stays lit.                                         | `always`, `short`                | `always`           |

With "Reduce motion" on in macOS nothing pulses.

### Tab bar

| Key                  | What                                    | Values                                            | Default   |
| -------------------- | --------------------------------------- | ------------------------------------------------- | --------- |
| `tabBar.side`        | Side                                    | `top`, `bottom`, `left`, `right`, `hidden`        | `top`     |
| `tabBar.height`      | Height. For a bar on the top or bottom. | 20–80 px                                          | `36`      |
| `tabBar.width`       | Width. For a bar on the left or right.  | 48–480 px                                         | `180`     |
| `tabBar.shape`       | Tab shape                               | `rounded`, `square`, `pill`, `underline`, `block` | `rounded` |
| `tabBar.tabHeight`   | Tab height                              | 16–64 px                                          | `26`      |
| `tabBar.tabMinWidth` | Narrowest tab                           | 28–400 px                                         | `88`      |
| `tabBar.tabMaxWidth` | Widest tab                              | 60–800 px                                         | `220`     |
| `tabBar.gap`         | Gap between tabs                        | 0–32 px                                           | `6`       |
| `tabBar.inset`       | Space before the first tab              | 0–48 px                                           | `6`       |
| `tabBar.fontSize`    | Tab text size                           | 8–24 px                                           | `12`      |

### Where things open

| Key                    | What                                                                                             | Values                                                        | Default |
| ---------------------- | ------------------------------------------------------------------------------------------------ | ------------------------------------------------------------- | ------- |
| `open.newSplit`        | A new split starts with. Automatic: a terminal when you split a terminal, otherwise the chooser. | `auto`, `chooser`, `terminal`, `browser`, `markdown`, `files` | `auto`  |
| `open.side`            | Links and previews open to the. Used when the workspace has no second split yet.                 | `right`, `left`, `down`, `up`                                 | `right` |
| `open.terminal`        | Terminal                                                                                         | `same`, `last`, `right`, `left`, `down`, `up`                 | `same`  |
| `open.browser`         | Browser                                                                                          | `same`, `last`, `right`, `left`, `down`, `up`                 | `same`  |
| `open.markdown`        | New markdown file                                                                                | `same`, `last`, `right`, `left`, `down`, `up`                 | `same`  |
| `open.file`            | File from the file list                                                                          | `same`, `last`, `right`, `left`, `down`, `up`                 | `same`  |
| `open.files`           | File browser                                                                                     | `same`, `last`, `right`, `left`, `down`, `up`                 | `same`  |
| `open.simulator`       | Mobile emulator                                                                                  | `same`, `last`, `right`, `left`, `down`, `up`                 | `right` |
| `splits.terminalPanes` | Split terminals inside one tab. Orca's older behaviour. Those panes can only hold terminals.     | `true`, `false`                                               | `false` |

### File browser

| Key                  | Does                                                                                                | Values                            | Default   |
| -------------------- | --------------------------------------------------------------------------------------------------- | --------------------------------- | --------- |
| `files.view`         | A new file browser starts as. Each one remembers the view you switch it to.                         | `list`, `columns`, `gallery`      | `list`    |
| `files.openIn`       | An opened file goes to                                                                              | `own`, `shared`, `same`           | `own`     |
| `files.openWith`     | Open with the mouse by                                                                              | `double`, `single`                | `double`  |
| `files.preview`      | Preview of the highlighted file. Automatic: beside the list when there is room, otherwise below it. | `auto`, `right`, `below`, `off`   | `auto`    |
| `files.previewSize`  | Preview size. Or drag the line beside it.                                                           | 20–80 %                           | `40`      |
| `files.sort`         | Sort by                                                                                             | `name`, `changed`, `size`, `kind` | `name`    |
| `files.foldersFirst` | Folders first                                                                                       | `true`, `false`                   | `true`    |
| `files.hidden`       | Show hidden files. Names that start with a dot.                                                     | `true`, `false`                   | `false`   |
| `files.places`       | Show places. The column with Home, pinned folders and disks.                                        | `true`, `false`                   | `true`    |
| `files.pinned`       | Pinned folders. Full paths with a colon between them. Easier: right-click a folder and pin it.      | paths with `:` between            | -         |
| `files.changed`      | Show the date column                                                                                | `true`, `false`                   | `true`    |
| `files.size`         | Show the size column                                                                                | `true`, `false`                   | `true`    |
| `files.kind`         | Show the kind column                                                                                | `true`, `false`                   | `false`   |
| `files.git`          | Show git changes                                                                                    | `true`, `false`                   | `true`    |
| `files.parents`      | Folders above, in Columns. As many as fit.                                                          | `0`, `1`, `2`, `3`                | `2`       |
| `files.keyBar`       | Key hints at the bottom                                                                             | `columns`, `always`, `never`      | `columns` |
| `files.confirmTrash` | Ask before moving to the Trash                                                                      | `true`, `false`                   | `false`   |

### File browser look

| Key                     | Does                                | Values                      | Default |
| ----------------------- | ----------------------------------- | --------------------------- | ------- |
| `files.font`            | Font                                | font name                   | -       |
| `files.textSize`        | Text size                           | 9–24 px                     | `13`    |
| `files.rowHeight`       | Row height                          | 18–72 px                    | `34`    |
| `files.iconSize`        | Icon size                           | 8–48 px                     | `15`    |
| `files.radius`          | Corner radius of rows and tiles     | 0–30 px                     | `7`     |
| `files.barHeight`       | Top bar height                      | 28–80 px                    | `44`    |
| `files.placesWidth`     | Places width. Or drag its edge.     | 100–400 px                  | `158`   |
| `files.columnWidth`     | Column width. Or drag its edge.     | 110–600 px                  | `200`   |
| `files.tileSize`        | Smallest tile in Gallery            | 90–640 px                   | `220`   |
| `files.tileGap`         | Space between tiles                 | 0–60 px                     | `6`     |
| `files.tileShape`       | Tile shape                          | `16/9`, `4/3`, `1/1`, `3/4` | `16/9`  |
| `files.tileFit`         | Pictures in tiles                   | `cover`, `contain`          | `cover` |
| `files.backgroundColor` | Background                          | CSS colour                  | theme   |
| `files.barColor`        | Top bar                             | CSS colour                  | theme   |
| `files.placesColor`     | Places background                   | CSS colour                  | theme   |
| `files.previewColor`    | Preview background                  | CSS colour                  | theme   |
| `files.tileColor`       | Tile background                     | CSS colour                  | theme   |
| `files.textColor`       | Text                                | CSS colour                  | theme   |
| `files.mutedColor`      | Quiet text. Dates, sizes and hints. | CSS colour                  | theme   |
| `files.lineColor`       | Lines                               | CSS colour                  | theme   |
| `files.iconColor`       | File icons                          | CSS colour                  | theme   |
| `files.folderColor`     | Folder icons                        | CSS colour                  | theme   |
| `files.hoverColor`      | Under the mouse                     | CSS colour                  | theme   |
| `files.selectionColor`  | Highlighted file                    | CSS colour                  | theme   |
| `files.outlineColor`    | Line around the highlighted file    | CSS colour                  | theme   |
| `files.markedColor`     | Selected files                      | CSS colour                  | theme   |

Without its own colours the file browser uses the app theme's: `--background`, `--foreground`, `--muted-foreground`, `--border`, `--card`, `--popover` and `--ring`. Changing those changes it too.

The keys inside the file browser are in [FILES.md](FILES.md).

### Text

| Key             | What                                                           | Values   | Default      |
| --------------- | -------------------------------------------------------------- | -------- | ------------ |
| `text.uiFont`   | App font. Terminal, editor and chat fonts are in Appearance.   | text     | theme / Orca |
| `text.codeFont` | Code font in the app                                           | text     | theme / Orca |
| `text.scale`    | App size. Scales text and spacing of the app around your tabs. | 70–160 % | `100`        |

In "Where things open", `same` is the focused split, `last` is the split that holds the newest tab of that type, and a direction uses the neighbour on that side or makes one. A split that already shows that type keeps new ones of it, so a second file does not open a third split. While `open.file` is not set, Orca's own rules decide where files open.

## Colours, Orca settings and CSS

- `colors`, `colors.light`, `colors.dark`: any Orca theme colour by its CSS name, on top of the chosen theme. Settings lists them all. The file editor follows them too.
- `orca`: pins these Orca settings from the same file: `theme`, `appFontFamily`, `editorFontFamily`, `terminalFontFamily`, `terminalFontSize`, `terminalFontWeight`, `terminalLineHeight`, `terminalCursorStyle`, `terminalCursorBlink`, `terminalCursorOpacity`, `terminalPaddingX`, `terminalPaddingY`, `terminalColorOverrides`, `terminalColorOverridesLight`, `terminalThemeDark`, `terminalThemeLight`, `terminalUseSeparateLightTheme`.
- `css`: any CSS, for what no option covers.

## Shortcuts (Mac)

All can be changed in **Settings > Shortcuts**, group "Splits". They work from every tab type, web pages included.

| Keys                        | Does                                                                                                         |
| --------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `Cmd+D` / `Cmd+Shift+D`     | Split right / down                                                                                           |
| `Cmd+Alt+Shift+Left` / `Up` | Split left / up                                                                                              |
| `Cmd+Ctrl+Arrow`            | Focus the split on that side                                                                                 |
| `Cmd+Ctrl+Shift+Arrow`      | Move the tab to the split on that side, or into a new one at the edge                                        |
| `Ctrl+Alt+Shift+Arrow`      | Swap two splits                                                                                              |
| `Ctrl+Alt+Arrow`            | Move the divider                                                                                             |
| `Cmd+Ctrl+=`                | Make all splits the same size                                                                                |
| no keys set                 | New terminal, browser, markdown file or file browser in a split on any side; turn terminal panes into splits |

`Cmd+D` no longer selects the next match in the file editor. Windows and Linux have no keys set for the new commands.

## Mouse

- Drag a tab to any edge of a split, to its middle to add it there, or into any tab bar.
- Hold a tab at an outer edge of the splits for about 0.3 s: the highlight grows to that whole side, and a drop moves all other splits aside. Pushing past the edge, over a sidebar, counts too. At the top, hold at the very top of the tab bar.
- Drag a terminal pane by its handle to the edge or the middle of another split. Its session keeps running. Panes cannot take a whole side yet.
- `...` in a tab bar, or right-click on a tab: new tab in a split, and "Turn Panes into Splits".
