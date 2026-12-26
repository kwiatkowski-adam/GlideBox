# GlideBox Brain, explained

State: 2026-12-26.

## What it is

The Brain is a **library and memory that all your AI agents share**, on your own computer.

Agents rarely lack knowledge. They can't find it. The Brain lets an agent look up the right skill, note or project doc, open only that, and leave a note when it learns something the next agent will need.

It is **off** until you turn it on.

## Turn it on

1. Settings → **Layout & Look** → group **Brain** → "Give agents the Brain".
2. Start a new chat or terminal. Sessions that already run don't get it.
3. Open the Brain tab from the menu where you open Files and Git.

| Switch                 | Default | What it does                                                                                                                                                  |
| ---------------------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Give agents the Brain  | off     | Everything below, except the two rows below                                                                                                                   |
| Shorten the skill list | on      | Claude no longer reads the skills it never used with every request. The Brain still finds them, and you can still type them. Works only while the Brain is on |
| Look after long chats  | off     | Claude sums up a chat at about 150,000 tokens instead of near 400,000. The summary is kept for later agents                                                   |

## What it knows

| Kind             | Where it comes from                                    | Who changes it                         |
| ---------------- | ------------------------------------------------------ | -------------------------------------- |
| **Skills**       | Your skill folders                                     | Only you. The Brain just reads them    |
| **Docs**         | Markdown files in the project                          | Only you. The Brain just reads them    |
| **Memories**     | Claude's own memory files for the project              | Claude                                 |
| **Notes**        | Saved by agents or written by you                      | Agents and you                         |
| **Earlier work** | Summaries of long chats, only with the third switch on | Written once, then you can delete them |

## What happens in a session

1. **You send a prompt.** If a skill or note clearly fits, the agent is told its name. Most of the time it is told nothing.
2. **The agent searches** when it wants to know more, and gets names with one line each.
3. **It opens one entry.** Only that text costs tokens.
4. **The same error comes twice.** Claude is pointed to the pitfall or how-to that fits, once.
5. **It learns something surprising.** It saves a short note: a fact, a how-to, a decision or a pitfall.
6. **The next agent finds that note**, whichever agent it is.

## What you decide

| Case                                                                                          | What happens                                                            |
| --------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| A note for one project                                                                        | Works at once                                                           |
| A note meant for **every** project                                                            | Works in its own project. You decide about the rest under **Review**    |
| A summary, or a note saved in the same turn, with content from the web or another tool server | No agent can read it until you accept it                                |
| A note whose file has changed                                                                 | Agents see "may be outdated". You click "Still true", edit or delete it |
| A note shown 8 times and never opened                                                         | It is no longer suggested. Search still finds it                        |
| A tool server that a project loads and never uses                                             | The Overview names it. You choose "Leave out here" or "Keep"            |

**Undo:** every change to a note can be undone. A deleted summary of earlier work is gone for good.

## What to look at in the tab

- **Overview:** how much is known, what was used, what needs you.
- **Library:** every entry, with search.
- **Review:** what waits for your decision, and notes with a problem.
- **Graph** and **Timeline:** how notes connect, and when they came.
- **Activity:** what each session searched, opened and saved. A chat's menu has "What this session used".
- **Projects:** notes, use and tool servers for each project.

## Your data

- Everything lies in `~/.glidebox/brain/` as plain markdown.
- There is no account and no upload. But what an agent opens goes to that agent's AI provider, like any file it reads.
- Your prompts and error texts are never recorded. The agents' searches are, for 3 months.
- Known kinds of passwords and keys are removed before a note is saved. That filter can miss one, so don't rely on it.
- A Bot's memory never enters the Brain, and no summary of a Bot's chat is kept.
- To remove everything, turn the Brain off and delete the folder.

## Which agents get what

| Agent                           | Search, open, save | Hints | Help after an error, long chats |
| ------------------------------- | ------------------ | ----- | ------------------------------- |
| Claude Code 2.1.347 or newer    | yes                | yes   | yes                             |
| Other agents in a GlideBox chat | yes                | yes   | no                              |
| Other agents in a terminal      | yes                | no    | no                              |

Your own Claude settings win. If you set a compact size, or start Claude with your own `--settings`, the Brain keeps out of the way.

## What is proven, and what isn't

| Claim                               | State                                                                                                    |
| ----------------------------------- | -------------------------------------------------------------------------------------------------------- |
| Finds the right skill               | 91% in the first three of 100 skills, on a public test set                                               |
| Costs no waiting                    | A hint takes about 2 ms. Each session's helper uses about 47 MB of memory                                |
| Bothers little                      | Speaks at 2 to 6% of prompts that no skill fits, and at 0 to 1% of errors without a fitting note         |
| Saves tokens                        | **Early sign only:** 23% fewer with 64 skills, 10% with 404. The test left out every skill and was small |
| "Look after long chats" saves money | **Not proven.** A simulation says 7 to 16%                                                               |
| Agents solve more tasks             | **Not shown**                                                                                            |

**Not tested:** Windows, Linux, WSL, SSH, the real Codex.

## Good to know

- **It starts empty.** With fewer than three entries it gives no hints. It gets better as notes collect.
- **Hints compare words.** Prompts in other languages rarely get one when your skills are in English. Search still works, because agents search in English.
- **The check for outside content has gaps.** It sees Claude Code's web tools and other tool servers, not what a shell command downloads, and it starts over with each prompt. Other agents have to say so themselves.
- **Notes can be wrong.** Agents are told to treat them as information, not orders. A look into Review now and then is enough.
- **Every teammate has their own Brain.** Nothing is shared between computers yet.

## On the command line

In a terminal inside GlideBox:

```
orca brain search "how do we release"
orca brain read note:<name>
orca brain review          what waits for you
orca brain check           notes with a problem
orca brain undo            takes back the last change
```
