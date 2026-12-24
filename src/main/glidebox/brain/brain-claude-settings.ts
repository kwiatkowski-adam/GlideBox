// What a person set in Claude Code's own settings files. `--settings` ranks above them, so ours must give way.
import { readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { brainPlace } from './brain-place'

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/** Fails on a file that is there but can't be read: then nobody knows what the person wants. */
async function readSettings(path: string): Promise<Record<string, unknown>> {
  let text: string
  try {
    text = await readFile(path, 'utf8')
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT') {
      return {}
    }
    throw error
  }
  const read: unknown = JSON.parse(text.replace(/^﻿/, ''))
  return isRecord(read) ? read : {}
}

/** The person's settings, the project's and the ones only for this checkout. */
export function claudeSettings(
  cwd: string | undefined,
  configDir: string | null
): Promise<Record<string, unknown>[]> {
  const home = configDir ?? (process.env.CLAUDE_CONFIG_DIR?.trim() || join(homedir(), '.claude'))
  const place = cwd ? brainPlace(cwd) : null
  const folders = place && cwd ? [...new Set([cwd, place.root, place.repo])] : []
  return Promise.all(
    [
      join(home, 'settings.json'),
      ...folders.flatMap((folder) =>
        ['settings.json', 'settings.local.json'].map((name) => join(folder, '.claude', name))
      )
    ].map(readSettings)
  )
}

/** Whether a person chose when chats are shortened, for every model or for one. */
export const choosesCompactSize = (settings: readonly Record<string, unknown>[]): boolean =>
  settings.some(
    ({ autoCompactWindow, modelSettings }) =>
      autoCompactWindow !== undefined ||
      (isRecord(modelSettings) &&
        Object.values(modelSettings).some(
          (model) => isRecord(model) && model.autoCompactWindow !== undefined
        ))
  )

/** Servers that a person's own hooks call: no session shows that they are in use. */
export function serversInHooks(settings: readonly Record<string, unknown>[]): Set<string> {
  const text = JSON.stringify(settings.map(({ hooks }) => hooks ?? null))
  return new Set(
    [...text.matchAll(/"server":("(?:[^"\\]|\\.)*")/g)].map((match) => String(JSON.parse(match[1])))
  )
}
