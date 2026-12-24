// What each session got from the Brain, so a person can see it. One line a use, one file a month.
import { appendFileSync, mkdirSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import type { BrainUse } from '../../../shared/glidebox/brain/brain-types'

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

/** Newest first. */
export function brainUses(
  home: string,
  wanted: { session?: string; project?: string; limit?: number } = {}
): BrainUse[] {
  const limit = wanted.limit ?? 200
  const found: BrainUse[] = []
  for (const month of months(home).toReversed()) {
    const lines = readFileSync(join(folderOf(home), month), 'utf8')
      .split('\n')
      .toReversed()
    for (const line of lines) {
      if (found.length >= limit) {
        return found
      }
      try {
        const use: BrainUse = JSON.parse(line)
        if (
          (wanted.session === undefined || use.session === wanted.session) &&
          (wanted.project === undefined || use.project === wanted.project)
        ) {
          found.push(use)
        }
      } catch {
        // The empty last line, or one cut off by a crash.
      }
    }
  }
  return found
}
