<h1 align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/glidebox/logo-on-dark.svg" />
    <img src="docs/assets/glidebox/logo-on-light.svg" alt="GlideBox" width="220" />
  </picture>
</h1>

<p align="center">
  <picture><source media="(prefers-reduced-motion: reduce)" srcset="docs/assets/glidebox/hero.poster.jpg"><img src="docs/assets/glidebox/hero.webp" alt="One workspace. Your terms. Shortcuts, a terminal, an agent, a browser and files in splits that keep rearranging" width="100%"></picture>
</p>

<p align="center">
  Agents, terminals, files, browsers and git side by side in one app.<br />
  Arrange it, restyle it and make it yours.
</p>

<p align="center">
  <a href="#install"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/assets/glidebox/readme/b-get-dark.svg"><img src="docs/assets/glidebox/readme/b-get-light.svg" alt="Get it for Mac" height="44"></picture></a>&nbsp;
  <a href="#install-with-an-agent"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/assets/glidebox/readme/b-agent-dark.svg"><img src="docs/assets/glidebox/readme/b-agent-light.svg" alt="Install with an agent" height="44"></picture></a>&nbsp;
  <a href="https://glidebox.app"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/assets/glidebox/readme/b-site-dark.svg"><img src="docs/assets/glidebox/readme/b-site-light.svg" alt="glidebox.app" height="44"></picture></a>&nbsp;
  <a href="https://glidebox.app/docs"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/assets/glidebox/readme/b-docs-dark.svg"><img src="docs/assets/glidebox/readme/b-docs-light.svg" alt="Docs" height="44"></picture></a>
</p>

<p align="center">
  <a href="#features">Features</a> &nbsp;·&nbsp; <a href="#agents">Agents</a> &nbsp;·&nbsp; <a href="#make-it-yours">Make it yours</a> &nbsp;·&nbsp; <a href="#shortcuts">Shortcuts</a> &nbsp;·&nbsp; <a href="https://glidebox.app/changelog">Changelog</a>
</p>

<a id="install"></a>

<h2><picture><source media="(prefers-color-scheme: dark)" srcset="docs/assets/glidebox/readme/h-install-dark.svg"><img src="docs/assets/glidebox/readme/h-install-light.svg" alt="Install" height="34"></picture></h2>

For Macs with Apple silicon (M1 or newer). There is no download yet, so your Mac builds the app itself. You need no other tools and no experience: pick one of the two ways, copy the box with the button in its corner, and paste it.

<img src="docs/assets/glidebox/readme/tab-terminal.svg" alt="Way 1: Terminal" height="40">

Open **Terminal** (<kbd>⌘ Space</kbd>, type `Terminal`, <kbd>return</kbd>), paste this line and press <kbd>return</kbd>.

```sh
/bin/zsh -c "$(curl -fsSL https://raw.githubusercontent.com/kwiatkowski-adam/GlideBox/main/glidebox/setup.sh)"
```

It took 13 minutes on an M2 Max; a slower Mac or network needs longer. Leave the lid open meanwhile. When it is done, GlideBox opens from your Applications folder. If a window asks to install Apple's command line tools, click **Install**; the rest continues by itself.

<a id="install-with-an-agent"></a>

<img src="docs/assets/glidebox/readme/tab-agent.svg" alt="Way 2: Claude, Codex or another agent" height="40">

Paste this into Claude Code, Codex or any agent that can run commands on your Mac. It downloads, builds and checks everything, and sorts out what goes wrong.

```text
Install GlideBox on this Mac for me. It is an open source app:
https://github.com/kwiatkowski-adam/GlideBox

1. Read this script and tell me in two sentences what it does:
   https://raw.githubusercontent.com/kwiatkowski-adam/GlideBox/main/glidebox/setup.sh
2. Check that this Mac has Apple silicon and 10 GB of free space,
   and that GlideBox is not open.
3. Run this in the background, because it can take longer than your
   command time limit, and follow ~/.glidebox/setup.log until it ends:
   /bin/zsh -c "$(curl -fsSL https://raw.githubusercontent.com/kwiatkowski-adam/GlideBox/main/glidebox/setup.sh)"
   If a window asks to install Apple's command line tools, tell me to
   click Install, and wait.
4. If a step fails, read the log, fix the cause and run the command again.
   Do not use sudo. Do not change my shell files, Homebrew, Node or Rust.
   Ask me before you touch anything outside ~/.glidebox and /Applications.
5. Check that /Applications/GlideBox.app exists and opens, then tell me
   it is ready.
```

**To update,** quit GlideBox and paste the same line or prompt again.

<details>
<summary><b>What the line installs, and how to remove it</b></summary>

<br>

[`glidebox/setup.sh`](glidebox/setup.sh) does this, in this order. It never asks for your password, and checks the Node and Rust downloads against their published checksums.

| Step | What                                                    | Where                        |
| ---- | ------------------------------------------------------- | ---------------------------- |
| 1    | Apple's command line tools, if they are missing         | macOS installs them          |
| 2    | Node 24, Rust and pnpm, apart from any you already have | `~/.glidebox/toolchain`      |
| 3    | GlideBox's source and its packages                      | `~/.glidebox/source`         |
| 4    | The finished app                                        | `/Applications/GlideBox.app` |

This frees about 3 GB after installing. The next update downloads it again:

```sh
rm -rf ~/.glidebox/toolchain ~/.glidebox/source
```

pnpm keeps another 4 GB of downloaded packages in `~/Library/pnpm`. Delete that too if you do not use pnpm for anything else.

To remove GlideBox, also drag the app to the Trash. Your settings stay in `~/.glidebox` and `~/Library/Application Support/glidebox` until you delete them.

</details>

<details>
<summary><b>Build it by hand, with your own tools</b></summary>

<br>

| You need                   | Get it with                                                       |
| -------------------------- | ----------------------------------------------------------------- |
| Apple's command line tools | `xcode-select --install`                                          |
| Node 24                    | the installer from [nodejs.org](https://nodejs.org/en/download)   |
| pnpm                       | `npm install -g pnpm`                                             |
| Rust, through rustup       | `curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs \| sh` |

Then open a new Terminal window and paste all of this:

```sh
git clone --depth 1 https://github.com/kwiatkowski-adam/GlideBox.git && cd GlideBox &&
pnpm install --frozen-lockfile &&
pnpm -C mobile install --frozen-lockfile &&
pnpm run build:native &&
glidebox/install.sh
```

</details>

<details>
<summary><b>It stopped, or something looks wrong</b></summary>

<br>

- **Run the same line again first.** It keeps the tools it already has. Closing the lid or losing the network stops a build.
- **"GlideBox is open."** Quit it with <kbd>⌘ Q</kbd>, then paste the line again.
- **Command line tools too old.** Update them in **System Settings > General > Software Update**.
- **Anything else.** The full output is in `~/.glidebox/setup.log`. Give it to your agent, or [open an issue](https://github.com/kwiatkowski-adam/GlideBox/issues) with its last lines.
- **macOS asks for permissions again after an update.** The app is signed only for the Mac that built it, so this is expected.

</details>

GlideBox sends no usage data and does not update itself. It keeps its own settings, so it can run next to Orca. Windows and Linux are untested.

<a id="features"></a>

<h2><picture><source media="(prefers-color-scheme: dark)" srcset="docs/assets/glidebox/readme/h-film-dark.svg"><img src="docs/assets/glidebox/readme/h-film-light.svg" alt="Filmed in the real app." height="34"></picture></h2>

No mockups. Every clip is the real app, with the waits cut.

<picture><source media="(prefers-reduced-motion: reduce)" srcset="docs/assets/glidebox/every-tab.poster.jpg"><img src="docs/assets/glidebox/every-tab.webp" alt="Four tabs in one split become four splits by keyboard, then a divider is dragged and everything follows" width="100%"></picture>

### Every tab, any split

Terminals, agents, browsers, files, git and notes are all equal. Put any of them next to any other, on any side, and nothing running is lost when it moves. <kbd>⌘ D</kbd> splits right, <kbd>⌘ ⇧ D</kbd> splits below.

<table>
<tr>
<td width="50%" valign="top">

<picture><source media="(prefers-reduced-motion: reduce)" srcset="docs/assets/glidebox/drag.poster.jpg"><img src="docs/assets/glidebox/drag.webp" alt="A terminal dragged under an agent, a browser to the whole left side, then the terminal around the agent while the splits make room" width="100%"></picture>

### Drag it where you want it

Drop a tab on an edge for a new split, or in the middle to join one. Hold it at the outer edge of the window and it takes that whole side. With live preview on, the splits make room while you drag.

</td>
<td width="50%" valign="top">

<picture><source media="(prefers-reduced-motion: reduce)" srcset="docs/assets/glidebox/turn-into.poster.jpg"><img src="docs/assets/glidebox/turn-into.webp" alt="A terminal turned into a file browser, then into a web page, then into a terminal again, in the same split" width="100%"></picture>

### Turn one tab into another

<kbd>⌘ ⌃ T</kbd> makes a terminal a file browser, a web page, an agent or a git tab, in the same place. The file browser opens in the folder the terminal was in, and the other way round.

</td>
</tr>
<tr>
<td width="50%" valign="top">

<picture><source media="(prefers-reduced-motion: reduce)" srcset="docs/assets/glidebox/layout-look.poster.jpg"><img src="docs/assets/glidebox/layout-look.webp" alt="The same workspace with new gaps, corners, tab bar sides and colours" width="100%"></picture>

### Change how it looks

Gaps, corners, tab bar on any side, colours, fonts, drag motion and where new tabs open. Change them in Settings or in [one file](#make-it-yours). The open app follows at once.

</td>
<td width="50%" valign="top">

<picture><source media="(prefers-reduced-motion: reduce)" srcset="docs/assets/glidebox/agent-ring.poster.jpg"><img src="docs/assets/glidebox/agent-ring.webp" alt="A gradient ring around a finished agent, then a yellow ring around one that needs input" width="100%"></picture>

### A ring when an agent needs you

The split of an agent lights up. The gradient means it finished, yellow means it waits for your answer. An agent behind another tab lights only its own tab. Go there and it clears.

</td>
</tr>
<tr>
<td width="50%" valign="top">

<picture><source media="(prefers-reduced-motion: reduce)" srcset="docs/assets/glidebox/file-browser.poster.jpg"><img src="docs/assets/glidebox/file-browser.webp" alt="One folder as a list, as columns and as a gallery with previews, then a search that finds a file two folders down" width="100%"></picture>

### A file browser that keeps up

List, columns or gallery, with previews of code, markdown, pictures, video and PDF. <kbd>/</kbd> searches the folders below too. Works fully by keyboard or fully by mouse.

</td>
<td width="50%" valign="top">

<picture><source media="(prefers-reduced-motion: reduce)" srcset="docs/assets/glidebox/file-menu.poster.jpg"><img src="docs/assets/glidebox/file-menu.webp" alt="The file menu opens a note in its own split, then hands a code file to a Claude agent, whose prompt gets the path" width="100%"></picture>

### From file to agent

Press <kbd>Space</kbd> on a file to open it in its own split, hand it to a Claude agent, show it in Finder, or start a terminal right there.

</td>
</tr>
<tr>
<td width="50%" valign="top">

<picture><source media="(prefers-reduced-motion: reduce)" srcset="docs/assets/glidebox/git-tab.poster.jpg"><img src="docs/assets/glidebox/git-tab.webp" alt="All repos as an inbox, as a table and as tracks, then one pulled from GitHub" width="100%"></picture>

### Every repo, and what it needs

One tab for all your repos, on this Mac and on GitHub. It says in plain words what is not pushed, what is behind and who waits for your review, with the button that fixes it.

</td>
<td width="50%" valign="top">

<picture><source media="(prefers-reduced-motion: reduce)" srcset="docs/assets/glidebox/git-commit.poster.jpg"><img src="docs/assets/glidebox/git-commit.webp" alt="One line staged, a file dragged to Ready to commit, then a commit and a push" width="100%"></picture>

### From a change to GitHub

Stage files, blocks or single lines, commit and push, by mouse or keyboard. Discarding keeps a copy for 30 days, and a push never overwrites what is on GitHub.

</td>
</tr>
</table>

<picture><source media="(prefers-reduced-motion: reduce)" srcset="docs/assets/glidebox/brain.poster.jpg"><img src="docs/assets/glidebox/brain.webp" alt="A search in the Brain finds a note Claude saved about the checkout tests, then a graph in 2D and 3D shows how all notes connect" width="100%"></picture>

### The Brain, a memory your agents share

Agents look up the skill, note or project doc that fits, open only that, and save what they learn for the next one. You search all of it, edit notes, undo any change to them and see how they connect. Notes are plain files on your Mac. It is off until you turn it on in **Settings > Layout & Look**. [How it works](docs/readme/glidebox-brain.md)

<details>
<summary><b>More that GlideBox adds</b></summary>

<br>

- **Open where you want.** Choose the side each tab type opens on: terminals, browsers, notes, files, the file browser, git and the emulator. A split that already shows that type keeps getting it.
- **Your tab bar.** Top, bottom, left, right or hidden, in five shapes, with its own height and width.
- **Focus you can see.** Gaps, dividers, borders, a colour for the focused split, and dimming for the others.
- **Previews of almost anything.** Besides code, markdown, pictures, video and PDF, the file browser asks macOS for a picture of PSD, Word, ProRes and whatever else Quick Look can draw.
- **Search below.** <kbd>/</kbd> searches every folder under the open one through Spotlight, and falls back to `find` where Spotlight has no index.
- **Since you were away.** The Git tab lists what others did on GitHub since you last looked.
- **Back up to GitHub.** One button makes a private repo for a folder that has none, and pushes to it.
- **Sort out with Claude.** When a repo is in a state the buttons cannot fix, an agent opens in it with the problem written out.
- **Undo for git.** Discarding, amending, deleting a branch and dropping a stash keep a copy for 30 days. Pull only moves forward, and push never forces.
- **Terminal panes into splits.** Panes from Orca's split terminals become real splits that can hold any tab.
- **Theme, fonts and CSS from one file.** Any theme colour, the app and code fonts, the app size, Orca's terminal settings, and plain CSS for the rest.
- **Shortcut hints.** Rest on a button, a tab or a workspace to see the keys that do the same.

</details>

<a id="built-in"></a>

<h2><picture><source media="(prefers-color-scheme: dark)" srcset="docs/assets/glidebox/readme/h-rest-dark.svg"><img src="docs/assets/glidebox/readme/h-rest-light.svg" alt="The rest is built in." height="34"></picture></h2>

<table>
<tr>
<td width="33%" valign="top">

### Agents

**Orchestrate**<br>One agent splits a big task and starts workers.

**Run anywhere**<br>This computer, any SSH host or a server that stays on.

**Review notes**<br>Notes on exact lines of a diff, sent back to the agent.

</td>
<td width="33%" valign="top">

### Work

**GitHub and Linear**<br>Your issues in one place, a workspace from any of them.

**Checks**<br>Pull requests drafted from the diff, failing checks sent back.

**Notes**<br>Notes in a tab, beside the work they are about.

</td>
<td width="33%" valign="top">

### Extend

**Command line**<br>Agents create worktrees, drive the browser and schedule jobs.

**Plugins**<br>Themes, editors, languages and panels in a click.

**Shortcuts**<br>Every split, move and swap has a key you can change.

</td>
</tr>
</table>

<details>
<summary><b>Watch these in action</b></summary>

<br>

These come from [Orca](#credits), which GlideBox is built on.

<table>
<tr>
<td width="50%" valign="top">

<picture><source media="(prefers-reduced-motion: reduce)" srcset="docs/assets/readme-features/chat-or-terminal.poster.jpg"><img src="docs/assets/readme-features/chat-or-terminal.webp" alt="The same agent conversation as a chat and in the terminal" width="100%"></picture>

**Chat or terminal**<br>Move a conversation between a chat and the raw command line without losing context.

</td>
<td width="50%" valign="top">

<picture><source media="(prefers-reduced-motion: reduce)" srcset="docs/assets/readme-features/orchestration.poster.jpg"><img src="docs/assets/readme-features/orchestration.webp" alt="A coordinator agent splitting a task between two workers" width="100%"></picture>

**Orchestrate agents**<br>One agent splits a big task, starts workers in their own workspaces and brings the results back.

</td>
</tr>
<tr>
<td width="50%" valign="top">

<picture><source media="(prefers-reduced-motion: reduce)" srcset="docs/assets/glidebox/parallel-worktrees.poster.jpg"><img src="docs/assets/glidebox/parallel-worktrees.webp" alt="Creating a worktree with its own agent" width="100%"></picture>

**Parallel worktrees**<br>Every task gets its own copy of the repo, so agents never get in each other's way.

</td>
<td width="50%" valign="top">

<picture><source media="(prefers-reduced-motion: reduce)" srcset="docs/assets/glidebox/remote.poster.jpg"><img src="docs/assets/glidebox/remote.webp" alt="Choosing which machine a new worktree runs on" width="100%"></picture>

**Run anywhere**<br>On this computer, any SSH host or a paired server, where agents keep running while your laptop sleeps.

</td>
</tr>
<tr>
<td width="50%" valign="top">

<picture><source media="(prefers-reduced-motion: reduce)" srcset="docs/assets/readme-features/annotate-ai-diffs.poster.jpg"><img src="docs/assets/readme-features/annotate-ai-diffs.webp" alt="A note on a changed line sent back to the agent" width="100%"></picture>

**Review AI output**<br>Leave notes on exact lines of a diff and send them back to the agent.

</td>
<td width="50%" valign="top">

<picture><source media="(prefers-reduced-motion: reduce)" srcset="docs/assets/readme-features/git-integration.poster.jpg"><img src="docs/assets/readme-features/git-integration.webp" alt="Drafting a commit and a pull request" width="100%"></picture>

**Commits and pull requests**<br>Draft both from the diff, then send failing checks or review comments to an agent.

</td>
</tr>
<tr>
<td width="50%" valign="top">

<picture><source media="(prefers-reduced-motion: reduce)" srcset="docs/assets/readme-features/design-mode.poster.jpg"><img src="docs/assets/readme-features/design-mode.webp" alt="Picking a button in the browser and sending it to the agent" width="100%"></picture>

**Design mode**<br>Click any element in the built-in browser and send its HTML, styles and selector to your agent.

</td>
<td width="50%" valign="top">

<picture><source media="(prefers-reduced-motion: reduce)" srcset="docs/assets/readme-features/github-linear-tasks.poster.jpg"><img src="docs/assets/readme-features/github-linear-tasks.webp" alt="Linear issues, with a workspace started from one" width="100%"></picture>

**GitHub and Linear**<br>See your issues in one place and start a workspace from any of them.

</td>
</tr>
<tr>
<td width="50%" valign="top">

<picture><source media="(prefers-reduced-motion: reduce)" srcset="docs/assets/readme-features/orca-cli.poster.jpg"><img src="docs/assets/readme-features/orca-cli.webp" alt="An agent starting a worker in a new worktree from the command line" width="100%"></picture>

**Command line**<br>Agents create worktrees, start workers, drive the browser and schedule jobs. The command is still called <code>orca</code>.

</td>
<td width="50%" valign="top">

<picture><source media="(prefers-reduced-motion: reduce)" srcset="docs/assets/readme-features/plugins.poster.jpg"><img src="docs/assets/readme-features/plugins.webp" alt="Installing a theme from the plugin catalog" width="100%"></picture>

**Plugins**<br>Themes, editors, languages and panels, installed in a click.

</td>
</tr>
</table>

</details>

<details>
<summary><b>Also inside</b></summary>

<br>

- **Jump anywhere.** One shortcut finds any workspace or tab, across every repo and machine.
- **Rich previews.** Images, PDFs, notebooks and Markdown open next to the agent that made them.
- **Drag files to agents.** From the file browser, the side panel or the desktop, straight into a prompt.
- **Mobile emulator.** An iOS Simulator or Android emulator beside your agent, which can tap and type in it.
- **Dictation.** Press a shortcut and talk into the prompt or the terminal.
- **Usage and accounts.** See how much of your agent limits is left, and switch accounts without logging out.
- **Automations.** Run a prompt on a schedule, on any repo.
- **Computer use.** Agents can see and drive desktop apps when there is no command line for the job.

The code for bots and for the phone app is still here, but neither has been tested in GlideBox.

</details>

<a id="agents"></a>

<h2><picture><source media="(prefers-color-scheme: dark)" srcset="docs/assets/glidebox/readme/h-agents-dark.svg"><img src="docs/assets/glidebox/readme/h-agents-light.svg" alt="Works with any agent." height="34"></picture></h2>

If it runs in a terminal, it runs in GlideBox. Run several side by side, each in its own copy of the repo. Install the agents you want and sign in to them as usual; GlideBox needs no account.

<img src="docs/assets/glidebox/readme/agents.webp" alt="Claude Code, Codex, Grok, Cursor, GitHub Copilot, Muse, DeepSeek Harness, ZCode, OpenCode, MiMo Code, Amp, OpenClaude, Antigravity, Pi, oh-my-pi, Hermes Agent, Devin, Goose, Auggie and Autohand Code" width="100%">

<details>
<summary><b>All agents, with links to install them</b></summary>

<br>

<p>
  <a href="https://docs.anthropic.com/claude/docs/claude-code"><kbd><img src="docs/assets/claude-logo.svg" alt="Claude Code logo" width="16" valign="middle" /> Claude Code</kbd></a> &nbsp;
  <a href="https://github.com/openai/codex"><kbd><img src="https://www.google.com/s2/favicons?domain=openai.com&sz=64" alt="Codex logo" width="16" valign="middle" /> Codex</kbd></a> &nbsp;
  <a href="https://x.ai/cli"><kbd><img src="https://www.google.com/s2/favicons?domain=x.ai&sz=64" alt="Grok logo" width="16" valign="middle" /> Grok</kbd></a> &nbsp;
  <a href="https://cursor.com/cli"><kbd><img src="https://www.google.com/s2/favicons?domain=cursor.com&sz=64" alt="Cursor logo" width="16" valign="middle" /> Cursor</kbd></a> &nbsp;
  <a href="https://docs.github.com/en/copilot/how-tos/set-up/install-copilot-cli"><kbd><img src="https://www.google.com/s2/favicons?domain=github.com&sz=64" alt="GitHub Copilot logo" width="16" valign="middle" /> GitHub Copilot</kbd></a> &nbsp;
  <a href="https://dev.meta.ai/docs/muse-code"><kbd><img src="src/shared/agent-icons/muse.png" alt="Muse logo" width="16" valign="middle" /> Muse</kbd></a> &nbsp;
  <a href="https://deepseek-harness.github.io/deepseek-harness/"><kbd><img src="src/shared/agent-icons/dsh.png" alt="DeepSeek Harness logo" width="16" valign="middle" /> DeepSeek Harness</kbd></a> &nbsp;
  <a href="https://zcode.z.ai/en/docs"><kbd><img src="src/shared/agent-icons/zcode.png" alt="ZCode logo" width="16" valign="middle" /> ZCode</kbd></a> &nbsp;
  <a href="https://opencode.ai/docs/cli/"><kbd><img src="https://www.google.com/s2/favicons?domain=opencode.ai&sz=64" alt="OpenCode logo" width="16" valign="middle" /> OpenCode</kbd></a> &nbsp;
  <a href="https://mimo.xiaomi.com/coder"><kbd><img src="https://www.google.com/s2/favicons?domain=mimo.xiaomi.com&sz=64" alt="MiMo Code logo" width="16" valign="middle" /> MiMo Code</kbd></a> &nbsp;
  <a href="https://ampcode.com/manual#install"><kbd><img src="https://www.google.com/s2/favicons?domain=ampcode.com&sz=64" alt="Amp logo" width="16" valign="middle" /> Amp</kbd></a> &nbsp;
  <a href="https://openclaude.gitlawb.com/"><kbd><img src="resources/openclaude-logo.png" alt="OpenClaude logo" width="16" valign="middle" /> OpenClaude</kbd></a> &nbsp;
  <a href="https://antigravity.google/docs/getting-started?tab=cli"><kbd><img src="https://www.google.com/s2/favicons?domain=antigravity.google&sz=64" alt="Antigravity logo" width="16" valign="middle" /> Antigravity</kbd></a> &nbsp;
  <a href="https://pi.dev"><kbd><img src="https://pi.dev/favicon.svg" alt="Pi logo" width="16" valign="middle" /> Pi</kbd></a> &nbsp;
  <a href="https://omp.sh"><kbd><img src="https://omp.sh/favicon.svg" alt="oh-my-pi logo" width="16" valign="middle" /> oh-my-pi</kbd></a> &nbsp;
  <a href="https://hermes-agent.nousresearch.com/docs/"><kbd><img src="https://www.google.com/s2/favicons?domain=nousresearch.com&sz=64" alt="Hermes Agent logo" width="16" valign="middle" /> Hermes Agent</kbd></a> &nbsp;
  <a href="https://devin.ai/cli"><kbd><img src="https://www.google.com/s2/favicons?domain=devin.ai&sz=64" alt="Devin logo" width="16" valign="middle" /> Devin</kbd></a> &nbsp;
  <a href="https://goose-docs.ai/docs/quickstart/"><kbd><img src="https://www.google.com/s2/favicons?domain=goose-docs.ai&sz=64" alt="Goose logo" width="16" valign="middle" /> Goose</kbd></a> &nbsp;
  <a href="https://docs.augmentcode.com/cli/overview"><kbd><img src="https://www.google.com/s2/favicons?domain=augmentcode.com&sz=64" alt="Auggie logo" width="16" valign="middle" /> Auggie</kbd></a> &nbsp;
  <a href="https://github.com/autohandai/code-cli"><kbd><img src="https://www.google.com/s2/favicons?domain=autohand.ai&sz=64" alt="Autohand Code logo" width="16" valign="middle" /> Autohand Code</kbd></a> &nbsp;
  <a href="https://github.com/charmbracelet/crush"><kbd><img src="https://www.google.com/s2/favicons?domain=charm.sh&sz=64" alt="Charm logo" width="16" valign="middle" /> Charm</kbd></a> &nbsp;
  <a href="https://docs.cline.bot/cline-cli/overview"><kbd><img src="https://www.google.com/s2/favicons?domain=cline.bot&sz=64" alt="Cline logo" width="16" valign="middle" /> Cline</kbd></a> &nbsp;
  <a href="https://www.codebuddy.ai/cli"><kbd>CodeBuddy</kbd></a> &nbsp;
  <a href="https://www.codebuff.com/docs/help/quick-start"><kbd><img src="https://www.google.com/s2/favicons?domain=codebuff.com&sz=64" alt="Codebuff logo" width="16" valign="middle" /> Codebuff</kbd></a> &nbsp;
  <a href="https://freebuff.com"><kbd><img src="src/shared/agent-icons/freebuff.png" alt="Freebuff logo" width="16" valign="middle" /> Freebuff</kbd></a> &nbsp;
  <a href="https://commandcode.ai/docs/quickstart"><kbd><img src="https://www.google.com/s2/favicons?domain=commandcode.ai&sz=64" alt="Command Code logo" width="16" valign="middle" /> Command Code</kbd></a> &nbsp;
  <a href="https://docs.continue.dev/cli/quickstart"><kbd><img src="https://www.google.com/s2/favicons?domain=continue.dev&sz=64" alt="Continue logo" width="16" valign="middle" /> Continue</kbd></a> &nbsp;
  <a href="https://docs.factory.ai/cli/getting-started/quickstart"><kbd><img src="docs/assets/droid-logo.svg" alt="Droid logo" width="16" valign="middle" /> Droid</kbd></a> &nbsp;
  <a href="https://kilo.ai/docs/cli"><kbd><img src="https://raw.githubusercontent.com/Kilo-Org/kilocode/main/packages/kilo-vscode/assets/icons/kilo-light.svg" alt="Kilocode logo" width="16" valign="middle" /> Kilocode</kbd></a> &nbsp;
  <a href="https://www.kimi.com/code/docs/en/kimi-code-cli/getting-started.html"><kbd><img src="https://www.google.com/s2/favicons?domain=moonshot.cn&sz=64" alt="Kimi logo" width="16" valign="middle" /> Kimi</kbd></a> &nbsp;
  <a href="https://kiro.dev/docs/cli/"><kbd><img src="https://www.google.com/s2/favicons?domain=kiro.dev&sz=64" alt="Kiro logo" width="16" valign="middle" /> Kiro</kbd></a> &nbsp;
  <a href="https://github.com/mistralai/mistral-vibe"><kbd><img src="https://www.google.com/s2/favicons?domain=mistral.ai&sz=64" alt="Mistral Vibe logo" width="16" valign="middle" /> Mistral Vibe</kbd></a> &nbsp;
  <a href="https://github.com/QwenLM/qwen-code"><kbd><img src="https://www.google.com/s2/favicons?domain=qwenlm.github.io&sz=64" alt="Qwen Code logo" width="16" valign="middle" /> Qwen Code</kbd></a> &nbsp;
  <a href="https://support.atlassian.com/rovo/docs/install-and-run-rovo-dev-cli-on-your-device/"><kbd><img src="https://www.google.com/s2/favicons?domain=atlassian.com&sz=64" alt="Rovo Dev logo" width="16" valign="middle" /> Rovo Dev</kbd></a> &nbsp;
  <kbd>+ any CLI agent</kbd>
</p>

</details>

<a id="make-it-yours"></a>

<h2><picture><source media="(prefers-color-scheme: dark)" srcset="docs/assets/glidebox/readme/h-terms-dark.svg"><img src="docs/assets/glidebox/readme/h-terms-light.svg" alt="Your terms, in one file." height="34"></picture></h2>

Everything in **Settings > Layout & Look** is also in `~/.glidebox/glidebox.json`. Save it and the open app changes. If the file has a mistake, the last good look stays.

```json
{
  "$schema": "./glidebox.schema.json",
  "splits.gap": 12,
  "splits.radius": 16,
  "tabBar.side": "left",
  "open.markdown": "right",
  "colors.dark": { "--background": "#10202a" }
}
```

The schema beside it lists every option with its range, so an editor or an agent can write the file for you. Every option is also in the [docs](https://glidebox.app/docs#settings).

<a id="shortcuts"></a>

<h2><picture><source media="(prefers-color-scheme: dark)" srcset="docs/assets/glidebox/readme/h-keys-dark.svg"><img src="docs/assets/glidebox/readme/h-keys-light.svg" alt="Shortcuts" height="34"></picture></h2>

They work from every tab type, web pages included, and all can be changed in **Settings > Shortcuts**. They are set on macOS only.

| Keys                              | Does                                                                  |
| --------------------------------- | --------------------------------------------------------------------- |
| <kbd>⌘ D</kbd> / <kbd>⌘ ⇧ D</kbd> | Split right / below                                                   |
| <kbd>⌘ ⌥ ⇧ ←</kbd> / <kbd>↑</kbd> | Split left / above                                                    |
| <kbd>⌘ ⌃ arrow</kbd>              | Focus the split on that side                                          |
| <kbd>⌘ ⌃ ⇧ arrow</kbd>            | Move the tab to the split on that side, or into a new one at the edge |
| <kbd>⌃ ⌥ ⇧ arrow</kbd>            | Swap two splits                                                       |
| <kbd>⌃ ⌥ arrow</kbd>              | Move the divider                                                      |
| <kbd>⌘ ⌃ =</kbd>                  | Make all splits the same size                                         |
| <kbd>⌘ ⌃ T</kbd>                  | Turn the split into another type                                      |

The file browser and the Git tab have their own keys: [file browser](https://glidebox.app/docs#files-keys), [Git tab](https://glidebox.app/docs#git-keys).

<a id="develop"></a>

<h2><picture><source media="(prefers-color-scheme: dark)" srcset="docs/assets/glidebox/readme/h-develop-dark.svg"><img src="docs/assets/glidebox/readme/h-develop-light.svg" alt="Develop" height="34"></picture></h2>

```sh
glidebox/e2e.sh                  # splits, dragging, files, git: in the real app, hidden
glidebox/test.sh <test files>    # unit tests
pnpm run typecheck
node glidebox/icons.mjs          # draws every app icon from resources/glidebox
```

GlideBox's own code is in folders named `glidebox`, such as `src/shared/glidebox`. The name and logo are swapped in while building, by [`glidebox-brand.ts`](config/build-plugins/glidebox-brand.ts), so updates from the original project still merge. Found a problem? [Open an issue](https://github.com/kwiatkowski-adam/GlideBox/issues). Want to help? Read [CONTRIBUTING.md](.github/CONTRIBUTING.md). Security problems go through [SECURITY.md](.github/SECURITY.md).

<a id="credits"></a>

**Credits.** GlideBox is a fork of [Orca](https://github.com/stablyai/orca) by Lovecast Inc., used under the MIT License. Most of the code is theirs. GlideBox is a separate project: Orca's makers do not run or support it.

**License.** [MIT](LICENSE)

<p align="center"><a href="https://glidebox.app"><img src="docs/assets/glidebox/readme/mark.webp" alt="GlideBox, written in code characters" width="100%"></a></p>
