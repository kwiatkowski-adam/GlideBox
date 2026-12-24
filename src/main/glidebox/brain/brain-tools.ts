// The Brain as one agent session's tools. Three are listed; the hooks of Claude Code call two more.
import {
  BRAIN_NOTE_KINDS,
  type BrainItem,
  type BrainUse
} from '../../../shared/glidebox/brain/brain-types'
import { roughTokens } from './brain-words'
import type { Brain } from './brain'
import { hintAnswer, pageAnswer, savedAnswer, searchAnswer, twinAnswer } from './brain-answers'
import { recordBrainUse } from './brain-uses'

export const BRAIN_HINT_TOOL = 'brain_hint'
export const BRAIN_OUTSIDE_TOOL = 'brain_outside'

const text = (description: string) => ({ type: 'string', description })
const flag = (description: string) => ({ type: 'boolean', description })

export const BRAIN_TOOLS = [
  {
    name: 'brain_search',
    description:
      "Search what is already known here: skills, this project's notes and docs, and what agents learned before. Use it before you explore a project, when a task may have a skill, or when you wonder how something is done here. Returns names and one-liners; open one with brain_read.",
    inputSchema: {
      type: 'object',
      properties: {
        query: text(
          'What you want to do or know, in plain words. In English, whatever language the user writes; add their language only when notes or docs here use it'
        )
      },
      required: ['query']
    },
    annotations: { readOnlyHint: true, openWorldHint: false }
  },
  {
    name: 'brain_read',
    description: 'Open a skill, note, memory or part of a doc by the name brain_search gave.',
    inputSchema: {
      type: 'object',
      properties: { name: text('For example skill:release or doc:docs/setup.md#install') },
      required: ['name']
    },
    annotations: { readOnlyHint: true, openWorldHint: false }
  },
  {
    name: 'brain_save',
    description:
      'Save one thing the next agent in this project would otherwise have to find out again: a fact, a how-to, a decision and its reason, or a pitfall. Do it before you finish when something surprised you or took several files or tries to work out, also when the answer is spread over the code. Only what you verified; not what you changed, and not what one look at a file shows. Never secrets.',
    inputSchema: {
      type: 'object',
      properties: {
        title: text('Short name'),
        description: text('One line that says when this matters; it is what a search shows'),
        kind: { type: 'string', enum: BRAIN_NOTE_KINDS },
        text: text('The idea in markdown. Link related notes and skills with [[name]]'),
        evidence: text('What proves it: a file, a command, a commit'),
        for_every_project: flag(
          'True only when it holds outside this project too; a person decides'
        ),
        from_outside: flag(
          'True when it comes from the web or other content the user did not write'
        ),
        update: text('Name of a note this replaces'),
        anyway: flag('Save although a similar note exists')
      },
      required: ['title', 'description', 'kind', 'text']
    },
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false }
  }
]

type Args = Record<string, unknown>

const said = (args: Args, name: string): string =>
  typeof args[name] === 'string' ? args[name].trim() : ''

export class BrainSession {
  agent = 'agent'
  private outside = false
  private session: string | null
  private readonly seen = new Set<string>()

  constructor(
    private readonly brain: Brain,
    private readonly cwd: string,
    /** The chat this runs for, as GlideBox names it; a terminal has none, so its agent's own id counts. */
    private readonly chat: string | null,
    private readonly hintsOn: () => boolean
  ) {
    this.session = chat
  }

  private used(
    action: BrainUse['action'],
    items: readonly Pick<BrainItem, 'ref'>[],
    answer: string,
    query?: string
  ): string {
    const refs = items.map((item) => item.ref)
    recordBrainUse(this.brain.home, {
      session: this.session,
      agent: this.agent,
      project: this.brain.place(this.cwd).project,
      action,
      ...(query === undefined ? {} : { query }),
      refs,
      tokens: roughTokens(answer)
    })
    return answer
  }

  async call(name: string, args: Args): Promise<string> {
    switch (name) {
      case 'brain_search': {
        const query = said(args, 'query')
        const hits = await this.brain.search(this.cwd, query)
        return this.used('search', hits, searchAnswer(hits), query.slice(0, 300))
      }
      case 'brain_read': {
        const page = await this.brain.read(this.cwd, said(args, 'name'))
        const note =
          page.kind === 'note' ? this.brain.notes.get(page.ref.slice('note:'.length)) : null
        this.seen.add(page.ref)
        return this.used('read', [page], pageAnswer(page, note))
      }
      case 'brain_save':
        return this.save(args)
      case BRAIN_HINT_TOOL:
        return this.hint(args)
      case BRAIN_OUTSIDE_TOOL:
        this.outside = true
        return '{}'
      default:
        throw new Error(`There is no tool called ${name}.`)
    }
  }

  private async save(args: Args): Promise<string> {
    const kind = BRAIN_NOTE_KINDS.find((known) => known === args.kind) ?? 'fact'
    const result = await this.brain.save(
      this.cwd,
      {
        title: said(args, 'title'),
        description: said(args, 'description'),
        kind,
        body: said(args, 'text'),
        evidence: said(args, 'evidence') || null,
        forEveryone: args.for_every_project === true,
        outside: this.outside || args.from_outside === true,
        by: this.agent,
        session: this.session
      },
      { update: said(args, 'update') || undefined, anyway: args.anyway === true }
    )
    if ('twin' in result) {
      return twinAnswer(result.twin)
    }
    return this.used('save', [{ ref: `note:${result.note.id}` }], savedAnswer(result.note))
  }

  /** Runs as each prompt is sent, so it answers from the index as it is and brings it up to date after. */
  private hint(args: Args): string {
    this.outside = false
    this.session = this.chat ?? (said(args, 'session') || this.session)
    if (!this.hintsOn()) {
      return '{}'
    }
    const hits = this.brain.hints(
      this.cwd,
      said(args, 'prompt'),
      // Claude Code gives Claude its own memories already.
      (item) => this.seen.has(item.ref) || (item.kind === 'memory' && this.agent === 'claude')
    )
    void this.brain.refresh(this.cwd).catch(() => {})
    if (hits.length === 0) {
      return '{}'
    }
    hits.forEach((hit) => this.seen.add(hit.ref))
    const additionalContext = this.used('hint', hits, hintAnswer(hits))
    return JSON.stringify({
      hookSpecificOutput: { hookEventName: 'UserPromptSubmit', additionalContext }
    })
  }
}
