// Which of Claude Code's tool servers a person left out of a project's new sessions.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { writeSecureFile } from '../../../shared/secure-storage/secure-file'
import { questionWords } from './brain-words'

export type ServerChoices = {
  leftOut: string[]
  /** Decided to stay, so nobody asks again. */
  kept: string[]
}

const fileOf = (home: string, project: string): string =>
  join(home, 'projects', project, 'servers.json')

const names = (value: unknown): string[] =>
  Array.isArray(value)
    ? value.filter(
        (name): name is string => typeof name === 'string' && name.trim() === name && !!name
      )
    : []

export function serverChoices(home: string, project: string): ServerChoices {
  try {
    const read = JSON.parse(readFileSync(fileOf(home, project), 'utf8'))
    return { leftOut: names(read?.leftOut), kept: names(read?.kept) }
  } catch {
    return { leftOut: [], kept: [] }
  }
}

export function chooseServers(
  home: string,
  project: string,
  servers: readonly string[],
  choice: 'leave-out' | 'keep'
): void {
  const now = serverChoices(home, project)
  const without = (list: string[]): string[] => list.filter((name) => !servers.includes(name))
  const next: ServerChoices = {
    leftOut: [...without(now.leftOut), ...(choice === 'leave-out' ? servers : [])],
    kept: [...without(now.kept), ...(choice === 'keep' ? servers : [])]
  }
  writeSecureFile(fileOf(home, project), `${JSON.stringify(next, null, 2)}\n`)
}

const EVERY_NAME = new Set(['plugin', 'claude', 'ai', 'mcp', 'server', 'tools'])

/** The servers left out that a question seems to be about. */
export function leftOutFor(question: string, { leftOut }: ServerChoices): string[] {
  const words = new Set(questionWords(question))
  return leftOut.filter((name) =>
    questionWords(name).some((word) => !EVERY_NAME.has(word) && words.has(word))
  )
}
