// What each session got from the Brain, so a person can see it. One line a use, one file a month.
import { appendFileSync, mkdirSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import type { BrainStats, BrainUse } from '../../../shared/glidebox/brain/brain-types'

const KEPT_MONTHS = 3

const folderOf = (home: string): string => join(home, 'uses')

function months(home: string): string[] {
  try {
    return readdirSync(folderOf(home))
      .filter((name) => /^\d{4}-\d{2}\.jsonl$/.test(name))
      .sort()
  } catch {
    return []
  }
}

/** Never throws: a full disk must not cost the agent its answer. */
export function recordBrainUse(home: string, use: Omit<BrainUse, 'at'>): void {
  try {
    const at = new Date().toISOString()
    mkdirSync(folderOf(home), { recursive: true, mode: 0o700 })
    appendFileSync(
      join(folderOf(home), `${at.slice(0, 7)}.jsonl`),
      `${JSON.stringify({ at, ...use })}\n`,
      { mode: 0o600 }
    )
    for (const old of months(home).slice(0, -KEPT_MONTHS)) {
      rmSync(join(folderOf(home), old), { force: true })
    }
  } catch (error) {
    console.warn('[glidebox] the Brain could not record a use', error)
  }
}

/** Every use on record, newest first; a line cut off by a crash is left out. */
function* allUses(home: string): Generator<BrainUse> {
  for (const month of months(home).toReversed()) {
    const lines = readFileSync(join(folderOf(home), month), 'utf8').split('\n')
    for (const line of lines.toReversed()) {
      try {
        yield JSON.parse(line)
      } catch {
        // The empty last line, or one cut off by a crash.
      }
    }
  }
}

/** Newest first. */
export function brainUses(
  home: string,
  wanted: { session?: string; project?: string; limit?: number } = {}
): BrainUse[] {
  const limit = wanted.limit ?? 200
  const found: BrainUse[] = []
  for (const use of allUses(home)) {
    if (found.length >= limit) {
      break
    }
    if (
      (wanted.session === undefined || use.session === wanted.session) &&
      (wanted.project === undefined || use.project === wanted.project)
    ) {
      found.push(use)
    }
  }
  return found
}

const localDay = (at: string): string => {
  const date = new Date(at)
  const two = (part: number): string => String(part).padStart(2, '0')
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`
}

/**
 * Notes shown to agents in `project` this often since one last opened them: they don't earn a hint.
 * Searches still find them, and opening one starts the count again.
 */
export function ignoredNotes(home: string, project: string, enough = 8): Set<string> {
  const shown = new Map<string, number>()
  const opened = new Set<string>()
  for (const use of allUses(home)) {
    if (use.project !== project || use.action === 'save') {
      continue
    }
    for (const ref of use.refs) {
      if (use.action === 'read') {
        opened.add(ref)
      } else if (ref.startsWith('note:') && !opened.has(ref)) {
        shown.set(ref, (shown.get(ref) ?? 0) + 1)
      }
    }
  }
  return new Set([...shown].filter(([, times]) => times >= enough).map(([ref]) => ref))
}

/** All uses added up: by day for every project, and by entry for `project`. */
export function brainStats(home: string, project: string): BrainStats {
  const days = new Map<string, BrainStats['days'][number]>()
  const entries = new Map<string, BrainStats['entries'][number]>()
  for (const use of allUses(home)) {
    const { agent, action, tokens } = use
    const day = localDay(use.at)
    const key = JSON.stringify([day, use.project, agent, action])
    const row = days.get(key) ?? { day, project: use.project, agent, action, count: 0, tokens: 0 }
    row.count++
    row.tokens += tokens
    days.set(key, row)
    if (use.project !== project) {
      continue
    }
    for (const ref of use.refs) {
      // Newest first, so the first time an entry comes up is its last use.
      const entry = entries.get(ref) ?? { ref, opened: 0, shown: 0, last: use.at }
      if (action === 'read') {
        entry.opened++
      } else if (action !== 'save') {
        entry.shown++
      }
      entries.set(ref, entry)
    }
  }
  return { days: [...days.values()], entries: [...entries.values()] }
}
