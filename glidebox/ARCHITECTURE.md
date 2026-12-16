# How GlideBox is built

Orca is a TypeScript / Electron app: a main process, a bridge (`src/preload`) and the window (`src/renderer`). GlideBox adds its own files and small hooks. `git diff a23293adc0` shows every hook; that commit is the Orca version this is based on.

## GlideBox's own files

| Where                                                                         | What                                                                                                          |
| ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `src/shared/glidebox/glidebox-options.ts`, `tab-bar-options.ts`               | The one options table. An entry here gives the file key, the schema, the CSS variable and the row in Settings |
| `src/shared/glidebox/glidebox-config.ts`                                      | Reads the file, turns it into CSS, writes the schema                                                          |
| `src/shared/glidebox/split-layout.ts`                                         | Split geometry: neighbour on a side, divider beside a split, equal sizes                                      |
| `src/shared/glidebox/split-keybindings.ts`                                    | The split shortcuts                                                                                           |
| `src/main/glidebox/glidebox-config-file.ts`                                   | Reads, writes and watches `~/.glidebox/glidebox.json`                                                         |
| `src/preload/api/preferences/glidebox-bridge.ts`                              | `window.api.glidebox`: get, patch, reveal, onChanged                                                          |
| `src/renderer/src/glidebox/split-actions.ts`                                  | Split, move, swap, focus, resize, equalize. Start here for layout work                                        |
| `src/renderer/src/glidebox/split-shortcuts.ts`                                | Which shortcut runs which action                                                                              |
| `src/renderer/src/glidebox/open-placement.ts`                                 | Where a new tab of each type opens                                                                            |
| `src/renderer/src/glidebox/panes-to-splits.ts`                                | Turns terminal panes into splits, and pane dragging                                                           |
| `src/renderer/src/glidebox/workspace-edge.ts`, `held-edge-split.ts`           | Notices a tab held at an outer edge, and turns that into a drop on the whole side                             |
| `src/renderer/src/glidebox/drop-preview.ts`                                   | Where the highlight goes and, in live preview, where each split goes                                          |
| `src/renderer/src/glidebox/split-motion.ts`                                   | Slides splits and the live panes on them                                                                      |
| `src/renderer/src/glidebox/agent-attention.ts`, `AttentionRing.tsx`           | Which agents still wait for the person, and the ring around their split                                       |
| `src/renderer/src/glidebox/glidebox-store.ts`, `glidebox-install.ts`          | Settings in the window; puts CSS and `data-gb-*` attributes on the page                                       |
| `src/renderer/src/glidebox/GlideboxSettingsPane.tsx`, `NewTabInSplitMenu.tsx` | Settings page and menu                                                                                        |
| `src/renderer/src/assets/glidebox.css`                                        | All layout styling                                                                                            |
| `src/renderer/src/glidebox/files/`, `spf/`                                    | The file browser. Everything about it is in [FILES.md](FILES.md)                                              |
| `src/main/updater/updates-enabled.ts`                                         | Keeps Orca's updater off                                                                                      |
| `resources/glidebox/`                                                         | Icons                                                                                                         |
| `tests/e2e/layout/glidebox-equal-tabs.spec.ts`                                | The equality test and the other layout checks                                                                 |

To add a look option: one entry in the options table with a `css` variable, then use the variable in `glidebox.css`.

## Things that cost time to learn

- **Two split systems.** Tab splits ("tab groups") hold any tab; terminal panes live inside one terminal tab. GlideBox uses the first everywhere. Their direction words are opposite: `horizontal` in tab splits and `vertical` in terminal panes both mean side by side.
- **The main process owns the layout.** A tab move is only drawn about 40 ms after it is sent, so code that acts on moved tabs must wait for them (`whenMoved` in `split-actions.ts`). Several tabs go to position 0 in reverse order, because the target still reads as empty.
- **A split closes when its last tab leaves.** Swapping therefore puts an empty split beside each side first.
- **Keyboard focus moves the active split.** Anything that focuses late pulls the user back to the split they left. `focusContent` checks that its split is still current, and `showSplit` cancels an editor's waiting focus request, because the first markdown editor needs about half a second to load.
- **Focused web pages send keys to the app** only for shortcuts with `scope: 'tabs'`.
- **Live terminals, pages and editors are drawn in a layer above the splits**, so rounded corners, borders and dimming need their own rules in `glidebox.css`.
- **Live panes follow a split's CSS transform, and get resized by it.** They are placed with CSS anchors, and Chromium applies the anchor's transform to them. A split that slides would resize its terminal on every frame, so `split-motion.ts` pins live panes to fixed pixels first and moves them itself. It also moves and crops, never scales: scaled text looks broken in a preview that stays up.
- **A drop on a whole side is the `splitGroup` command with `edgeShare`.** `layoutAfterDrop` in `split-layout.ts` predicts the result for the live preview; `drop-prediction.test.ts` keeps the two equal. An older paired server ignores `edgeShare` and makes a normal split.
- **The agent ring keeps its own list of what was seen.** Orca marks an agent as read as soon as its split is on screen, so its marks would clear a ring before anyone looked. `agent-attention.ts` reads agent status directly and clears a ring only when the person goes to that split. It therefore works with notifications off, and it ignores Orca's mute settings. Terminal panes inside one tab share one ring.
- **The file editor takes its colours from code, not CSS.** `useOwnColors` passes the colours to `use-document-appearance.ts`.
- Orca writes theme plugin colours straight onto the page, so GlideBox's colours use `!important`.
- Orca's lint allows 300 lines per file. `AGENTS.md` holds Orca's other rules; they still apply.

## Identity

Bundle ID `com.glidebox.desktop`. App data in `~/Library/Application Support/glidebox`; logins, shortcuts and settings in `~/.glidebox`. Claude hook scripts stay shared with Orca in `~/.orca` on purpose, so both apps can run together.
