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

| Key                 | What                                                                                                | Values                          | Default |
| ------------------- | --------------------------------------------------------------------------------------------------- | ------------------------------- | ------- |
| `files.openIn`      | An opened file goes to its own split, one split shared by all files, or the file browser's split    | `own`, `shared`, `same`         | `own`   |
| `files.preview`     | Preview of the highlighted file. Automatic: beside the list when there is room, otherwise below it. | `auto`, `right`, `below`, `off` | `auto`  |
| `files.previewSize` | Preview size. Dragging the divider changes it too.                                                  | 20–80 %                         | `50`    |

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
