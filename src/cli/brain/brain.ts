import { readInjectedAgentSessionId } from '../../shared/agent-session/lifecycle/launch/agent-session-caller-env'
import { terminalSafe } from '../../shared/terminal/output/terminal-safe-text'
import {
  Brain,
  brainChanges,
  BrainSession,
  brainUses,
  searchAnswer
} from '../../main/glidebox/brain/brain-cli'
import {
  getOptionalPositiveIntegerFlag,
  getOptionalStringFlag,
  getRequiredStringFlag
} from '../arguments/flags'
import { runBrainServer } from './brain-serve'
import type { CommandHandler, HandlerContext } from '../dispatch/dispatch'
import { RuntimeClientError } from '../runtime/connection/types'

// Skill discovery logs its scans, and stdout is these commands' answer.
const toStdout = console.log.bind(console)
console.log = console.info = () => {}

const print = (json: boolean, value: unknown, text: string): void =>
  toStdout(json ? JSON.stringify(value, null, 2) : terminalSafe(text))

const noteId = (name: string): string => name.replace(/^note:/, '')

/** Runs one command on the Brain; the reason it refuses is the user's to read, not a crash. */
const withBrain =
  (work: (brain: Brain, ctx: HandlerContext) => Promise<void> | void): CommandHandler =>
  async (ctx) => {
    const brain = new Brain()
    try {
      await work(brain, ctx)
    } catch (error) {
      throw new RuntimeClientError(
        'invalid_argument',
        error instanceof Error ? error.message : String(error)
      )
    } finally {
      brain.close()
    }
  }

const session = (brain: Brain, { cwd, flags }: HandlerContext): BrainSession => {
  const one = new BrainSession(brain, cwd, readInjectedAgentSessionId() ?? null, () => false)
  one.agent = getOptionalStringFlag(flags, 'by') ?? 'you'
  return one
}

export const BRAIN_HANDLERS: Record<string, CommandHandler> = {
  'brain search': withBrain(async (brain, { cwd, flags, json }) => {
    const limit = getOptionalPositiveIntegerFlag(flags, 'limit')
    const hits = await brain.search(cwd, getRequiredStringFlag(flags, 'query'), limit)
    print(json, hits, searchAnswer(hits))
  }),
  'brain read': withBrain(async (brain, ctx) => {
    const name = getRequiredStringFlag(ctx.flags, 'name')
    if (ctx.json) {
      print(true, await brain.read(ctx.cwd, name), '')
      return
    }
    print(false, null, await session(brain, ctx).call('brain_read', { name }))
  }),
  'brain save': withBrain(async (brain, ctx) => {
    const { flags } = ctx
    const answer = await session(brain, ctx).call('brain_save', {
      ...Object.fromEntries(
        ['title', 'description', 'text'].map((name) => [name, getRequiredStringFlag(flags, name)])
      ),
      ...Object.fromEntries(
        ['kind', 'evidence', 'update'].map((name) => [name, getOptionalStringFlag(flags, name)])
      ),
      for_every_project: flags.get('for-every-project') === true,
      from_outside: flags.get('from-outside') === true,
      anyway: flags.get('anyway') === true
    })
    print(ctx.json, { answer }, answer)
  }),
  'brain review': withBrain((brain, { flags, json }) => {
    const name = getOptionalStringFlag(flags, 'name')
    if (name === undefined) {
      const waiting = brain.notes.waiting()
      const lines = waiting.map(
        (note) =>
          `${note.id}  ${note.status === 'review' ? 'from outside' : 'for every project?'}\n  ${note.title}: ${note.description}`
      )
      print(json, waiting, lines.join('\n') || 'Nothing waits for you.')
      return
    }
    const decision = (['accept', 'share', 'decline'] as const).filter(
      (flag) => flags.get(flag) === true
    )
    if (decision.length !== 1) {
      throw new Error('Say one of --accept, --share or --decline.')
    }
    const note = brain.notes.decide(noteId(name), decision[0])
    print(
      json,
      note,
      note ? `Done: note:${note.id}` : 'Done: the note is gone. `brain undo` brings it back.'
    )
  }),
  'brain history': withBrain((brain, { flags, json }) => {
    const name = getOptionalStringFlag(flags, 'name')
    const limit = getOptionalPositiveIntegerFlag(flags, 'limit') ?? 20
    const changes = brainChanges(brain.home, limit, name && noteId(name))
    const lines = changes.map(
      (change) =>
        `${change.id}  ${change.by} ${change.action} ${change.files.map((file) => file.note).join(', ')}`
    )
    print(json, changes, lines.join('\n') || 'No changes yet.')
  }),
  'brain undo': withBrain((brain, { flags, json }) => {
    const id = getOptionalStringFlag(flags, 'change') ?? brainChanges(brain.home, 1)[0]?.id
    if (!id) {
      throw new Error('There is nothing to undo.')
    }
    const change = brain.notes.undo(id)
    print(json, change, `Undone: ${change.files.map((file) => file.note).join(', ')}`)
  }),
  'brain delete': withBrain((brain, { flags, json }) => {
    const id = noteId(getRequiredStringFlag(flags, 'name'))
    brain.notes.remove(id)
    print(json, { id }, `Deleted ${id}. \`brain undo\` brings it back.`)
  }),
  'brain check': withBrain(async (brain, { cwd, json }) => {
    const problems = await brain.check(cwd)
    const lines = problems.map((problem) => `${problem.kind}  ${problem.note}  ${problem.about}`)
    print(json, problems, lines.join('\n') || 'All notes look good.')
  }),
  'brain uses': withBrain((brain, { flags, json }) => {
    const uses = brainUses(brain.home, {
      session: getOptionalStringFlag(flags, 'session'),
      limit: getOptionalPositiveIntegerFlag(flags, 'limit') ?? 30
    })
    const lines = uses.map(
      (use) =>
        `${use.at}  ${use.agent} ${use.action} ${use.query ?? ''} ${use.refs.join(', ')} (${use.tokens} tokens)`
    )
    print(json, uses, lines.join('\n') || 'No agent used the Brain yet.')
  }),
  'brain serve': ({ cwd }) => runBrainServer(cwd)
}
