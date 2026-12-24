// Finds the tool servers that Claude Code loads in a project and nobody there uses.
import type { BrainToolServer } from '../../../shared/glidebox/brain/brain-types'
import { claudeOwnServerNames } from '../../bots/bot-tools-claude'
import { claudeSettings, serversInHooks } from './brain-claude-settings'
import { checkouts, type BrainPlace } from './brain-place'
import type { ServerChoices } from './brain-servers'
import {
  toolPrefix,
  transcriptFacts,
  transcriptsOf,
  type Transcript,
  type TranscriptFacts
} from './brain-transcripts'

/** A first guess at what is enough to say "never". */
const ENOUGH_SESSIONS = 10
const ENOUGH_DAYS = 14
const MAX_SESSIONS = 100
const DAY = 24 * 60 * 60_000

const known = new Map<string, { stamp: string; facts: Promise<TranscriptFacts | null> }>()

/** Each session is read once, until it grows. */
function factsOf({ path, at, size }: Transcript): Promise<TranscriptFacts | null> {
  const stamp = `${at}:${size}`
  const last = known.get(path)
  if (last?.stamp === stamp) {
    return last.facts
  }
  const facts = transcriptFacts(path).catch(() => null)
  known.set(path, { stamp, facts })
  return facts
}

/**
 * The name a deny list needs, from the prefix of a server's tools. Only for servers that come from
 * Claude's own files, plugins and connectors: GlideBox's list has a switch for each project already.
 * A wrong guess is harmless, as it then names no server.
 */
function realName(
  prefix: string,
  own: readonly string[],
  named: ReadonlySet<string>
): string | null {
  const exact = [...own, ...named].find((name) => toolPrefix(name) === prefix)
  if (prefix.startsWith('claude_ai_')) {
    return exact ?? `claude.ai ${prefix.slice('claude_ai_'.length).replaceAll('_', ' ')}`
  }
  if (prefix.startsWith('plugin_')) {
    return exact ?? prefix.replace(/^plugin_([^_]+)_(.+)$/, 'plugin:$1:$2')
  }
  return own.find((name) => toolPrefix(name) === prefix) ?? null
}

export async function unusedServers(
  place: BrainPlace,
  choices: ServerChoices,
  /** Servers GlideBox gives to sessions itself. */
  given: ReadonlySet<string>
): Promise<BrainToolServer[]> {
  const sessions = (await transcriptsOf(checkouts(place))).slice(0, MAX_SESSIONS)
  if (sessions.length < ENOUGH_SESSIONS) {
    return []
  }
  const loaded = new Map<string, { sessions: number; first: number; last: number; size: number }>()
  const used = new Set<string>()
  const named = new Set<string>()
  // One after the other: this runs beside the interface.
  for (const session of sessions) {
    const facts = await factsOf(session)
    if (!facts) {
      // A session nobody can read may have used any of them.
      return []
    }
    facts.used.forEach((server) => used.add(server))
    facts.named.forEach((server) => named.add(server))
    for (const [server, size] of facts.loaded) {
      // Newest first, so the first size seen is the one of today.
      const row = loaded.get(server) ?? { sessions: 0, first: 0, last: session.at, size }
      loaded.set(server, { ...row, sessions: row.sessions + 1, first: session.at })
    }
  }
  const [own, settings] = await Promise.all([
    claudeOwnServerNames(process.env.CLAUDE_CONFIG_DIR?.trim() || null, place.root),
    claudeSettings(place.root, null)
  ])
  const spokenFor = new Set([
    ...given,
    ...serversInHooks(settings),
    ...choices.leftOut,
    ...choices.kept
  ])
  return [...loaded].flatMap(([prefix, { sessions: count, first, last, size }]) => {
    const name = realName(prefix, own, named)
    return name === null ||
      used.has(prefix) ||
      spokenFor.has(name) ||
      count < ENOUGH_SESSIONS ||
      last - first < ENOUGH_DAYS * DAY
      ? []
      : [{ name, sessions: count, tokens: Math.ceil(size / 4) }]
  })
}
