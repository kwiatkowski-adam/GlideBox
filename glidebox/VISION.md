# GlideBox: the idea

A personal app for coding with agents. It keeps what is good in Orca (look, plugins, integrations, agents) and adds the tab freedom of cmux, then goes further.

## The rule that decides everything

**Every tab has the same weight.** A terminal, browser, markdown file, file preview, diff, emulator or agent chat is just a tab. Any tab can go in any split, in any direction, at any depth, next to or stacked with any other tab. Every split has its own tab bar and can hold several tabs.

**100% customisation.** Everything about the layout of the workspace and about the theme can be changed. "Workspace" is the area that holds tabs and splits. The sidebars and settings pages stay where Orca puts them, but the theme covers the whole app.

Test for any new feature: if it works for one tab type only, and the content does not force that, it is wrong.

**Never switch apps.** Reading what Claude wrote, looking at images and videos, finding files: all of it happens in GlideBox. macOS keeps its own default apps; only files opened from inside GlideBox stay inside.

## Why a copy of Orca

Orca draws tabs equally inside, but its interface did not: `Cmd+D` split terminals only, previews always opened on the right, and gaps and tab bars had fixed sizes. Plugins cannot change that, so it needed its own app. Orca is MIT licensed, so a copy is allowed if its licence notice stays.

A new layout engine was considered and rejected. Orca's own engine survived 5,000 random moves with mixed tabs without losing one.

## Decisions

| Decision                                                                       | Reason                                                                                                                        |
| ------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------- |
| Keep Orca's layout engine                                                      | It already holds any tab anywhere; only the interface was in the way                                                          |
| `Cmd+D` splits whatever tab is focused                                         | The old terminal-only panes cannot hold other tabs. They remain as an option and can be turned into splits with sessions kept |
| One settings file, applied live                                                | Can be changed in Settings, by hand or by Claude                                                                              |
| GlideBox code in its own files, small hooks in Orca's                          | Keeps merges with Orca manageable                                                                                             |
| Orca updates merged by hand with Claude                                        | Orca changes very fast; an automatic merge would break things unseen                                                          |
| Own name, ID, data folder; updater and telemetry off                           | Runs beside the official Orca and can never be overwritten by it                                                              |
| The file browser is GlideBox's own, with the keys of `spf`                     | The real `spf` in a frame worked, but always looked like a terminal. The app's look and theme matter more                     |
| Claude does the work on files; the file browser opens, previews and hands over | Keeps it small                                                                                                                |
| Private repo now, public version later                                         | Open questions below must be answered first                                                                                   |

## Roadmap

1. **Separate app.** Done.
2. **Equal tabs.** Done.
3. **Custom layout and theme.** Done.
4. **File browser.** Done. See [FILES.md](FILES.md).
5. **Agent layout commands.** Say "preview on the right, logs below" and Claude arranges it. Goal: 3 terminals, 2 markdown files and 1 browser from one sentence. Orca issues #67148 and #63947 ask for the same, so it could be offered to Orca.
6. **Scenes.** Save a named layout (splits, sizes, tabs, files, addresses, terminal folders) and switch with one shortcut. Must never restart an agent or run a command without asking.
7. **Canvas.** Free placement with pan, zoom, snapping and overview; each card is a split with its own tabs. Look at Orca PRs #18975 and #19606 first. Start with a small test of whether browser tabs can zoom, because Orca draws them in a separate layer.
8. **Public release.** Own branding, licence notice, Apple signing, own update feed.

## Open questions

- Claude agent teams may still open terminal-only panes. Turn them into splits automatically?
- Do Orca's terms allow an unofficial app to use its sign-in, connectors and phone relay? Needed before stage 8.
- Should loading a Scene close the current tabs or keep them in a spare split?
