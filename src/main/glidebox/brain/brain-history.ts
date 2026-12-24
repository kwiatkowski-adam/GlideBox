// Both sides of every change to the notes, one file each, so two processes never share one.
import { readdirSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import type { BrainChange } from '../../../shared/glidebox/brain/brain-types'
import { writeSecureFile } from '../../../shared/secure-storage/secure-file'

const CHANGE_ID = /^[0-9TZ-]+-[0-9a-f]{8}$/
const KEPT_CHANGES = 2_000

const folderOf = (home: string): string => join(home, 'history')

function oldestFirst(home: string): string[] {
  try {
    return readdirSync(folderOf(home))
      .filter((name) => name.endsWith('.json'))
      .sort()
  } catch {
    return []
  }
}

export function recordBrainChange(home: string, change: BrainChange): void {
  writeSecureFile(join(folderOf(home), `${change.id}.json`), JSON.stringify(change), {
    durable: 'compatible'
  })
  for (const old of oldestFirst(home).slice(0, -KEPT_CHANGES)) {
    rmSync(join(folderOf(home), old), { force: true })
  }
}

export function readBrainChange(home: string, id: string): BrainChange | null {
  if (!CHANGE_ID.test(id)) {
    return null
  }
  try {
    return JSON.parse(readFileSync(join(folderOf(home), `${id}.json`), 'utf8'))
  } catch {
    return null
  }
}

/** Newest first. */
export function brainChanges(home: string, limit = 100, note?: string): BrainChange[] {
  const found: BrainChange[] = []
  for (const name of oldestFirst(home).toReversed()) {
    const change = readBrainChange(home, name.slice(0, -'.json'.length))
    if (change && (note === undefined || change.files.some((file) => file.note === note))) {
      found.push(change)
    }
    if (found.length >= limit) {
      break
    }
  }
  return found
}
