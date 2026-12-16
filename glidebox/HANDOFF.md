# GlideBox handoff

Start here. State on 16 December 2026.

GlideBox is a personal coding app made from Orca. **Every tab, of any type, can go in any split in any direction, and everything about the workspace layout and the theme can be changed.**

| File                                                                               | Read it for                                                                   |
| ---------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| [VISION.md](VISION.md)                                                             | The idea, the core rule, decisions and their reasons, roadmap, open questions |
| [SETTINGS.md](SETTINGS.md)                                                         | Every option in the settings file, shortcuts, mouse gestures                  |
| [FILES.md](FILES.md)                                                               | The file browser: keys, menu, how it is built                                 |
| [ARCHITECTURE.md](ARCHITECTURE.md)                                                 | Where the code is, and what cost time to learn                                |
| [WORKFLOW.md](WORKFLOW.md)                                                         | Build, test, take updates from Orca                                           |
| [../docs/designs/glidebox-tab-control.md](../docs/designs/glidebox-tab-control.md) | The approved design                                                           |

## Where it stands

Stages 1 to 4 are built: the separate app, equal tabs, custom layout and theme, and the file browser. Dragging is animated, and a tab held at an outer edge takes that whole side. A split whose agent finished or needs input gets a ring. Based on Orca commit `a23293adc0`.

Checked in a hidden app:

- Terminal, browser and markdown each open next to each other by shortcut, on all four sides, without ending a terminal session.
- Move, swap, focus, resize and equalize. Dragging a tab, and dragging a terminal pane, to a split edge.
- The drag highlight glides between zones. Holding at each of the four outer edges, dropping there, live preview and Escape, all without resizing a terminal during the drag.
- The agent ring: finished and needs input, every look setting, and clearing it by going there. The test reports the agent's status itself; no real agent ran.
- Terminal panes turn into splits with the same sessions.
- Tab bar on every side, gaps, corners, focus border, colours and the Settings page change the open app. So does editing the file by hand. A broken file keeps the last good look.
- A mixed layout with its sizes comes back after a restart.
- The file browser: its three views, narrow and wide; selecting, opening, right-click and dragging by mouse; new, rename, copy, cut, paste and Trash; search; a view per tab that survives a reload; previews; files into their own splits; the `Space` menu by keys, and the path arriving in a running agent's prompt (a stand-in program named `claude`). It follows light, dark and custom colours.
- 2,146 unit tests beside the changed files pass. The packaged app starts and reads the settings file.

Not checked:

- Dragging files in from Finder, and very slow or network disks in the file browser.
- "Refer to agent" with a real Claude, and with "New agent". The menu on links in a terminal or chat.
- How the drag animation feels on a busy workspace, with many splits and heavy web pages.
- Every pair of tab types by drag. Diff, emulator and agent chat tabs in the new commands.
- Many tabs in a side tab bar, where Orca only draws the tabs it thinks are visible.
- Sign-in, the phone app, and remote machines.
- Windows and Linux. They have no default keys for the new commands.

## Known limits

- For about 0.1 s after a tab opens it can still take the keyboard, so two shortcuts faster than that may act on the wrong split.
- Two splits cannot be swapped while one of them is empty.
- Many texts still say "Orca", and new GlideBox texts are English only.
- The file browser shows this computer's files only, searches one folder at a time, and cannot undo a move.
- There is no Apple certificate, so macOS may ask for permissions again after each build.
- GlideBox and Orca share the Claude and Codex hook scripts in `~/.orca`. The app started last writes its own version.

## Next

1. Use it daily for a while and collect what gets in the way.
2. Stage 5, agent layout commands. Plan: let the `glidebox` command line read the layout and run the actions in `split-actions.ts`. Settle the agent-teams question in `VISION.md` first.
3. First merge from Orca, following `WORKFLOW.md`. The longer it waits, the harder it gets.
4. Then Scenes, then canvas.
