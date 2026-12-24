// What Claude Code's own session files say about tools: names and sizes, never what was asked or answered.
// Their format is not documented, so anything unexpected counts as "not known".
import { createReadStream } from 'node:fs'
import { readdir, stat } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline'

export type TranscriptFacts = {
  /** Servers the session loaded: the characters they put in its context, by the prefix of their tools. */
  loaded: Map<string, number>
  /** Real names of the servers that brought instructions. */
  named: Set<string>
  /** Prefixes and names of servers whose tools or resources were used. */
  used: Set<string>
  /** Files the session wrote, as full paths. */
  written: Set<string>
  /** It read the web, or anything another server gave it. */
  outside: boolean
}

const OWN_SERVER = 'glidebox-brain'
// Read only the lines that can matter; the rest of a session is not even parsed.
const TELLING =
  /"type":"(?:deferred_tools_delta|mcp_instructions_delta)"|"name":"(?:Edit|Write|MultiEdit|NotebookEdit|WebFetch|WebSearch|ReadMcpResourceTool|ListMcpResourcesTool|mcp__)/

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
const texts = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((one): one is string => typeof one === 'string') : []

/** A server's name as Claude Code writes it into the names of its tools. */
export const toolPrefix = (server: string): string => server.replace(/[^a-zA-Z0-9_-]/g, '_')

const prefixOf = (tool: string): string | null => /^mcp__(.+?)__/.exec(tool)?.[1] ?? null

const noFacts = (): TranscriptFacts => ({
  loaded: new Map(),
  named: new Set(),
  used: new Set(),
  written: new Set(),
  outside: false
})

function readAttachment(facts: TranscriptFacts, attachment: Record<string, unknown>): void {
  const names = texts(attachment.addedNames)
  const add = (server: string, size: number): void => {
    facts.loaded.set(server, (facts.loaded.get(server) ?? 0) + size)
  }
  if (attachment.type === 'deferred_tools_delta') {
    for (const tool of names) {
      const server = prefixOf(tool)
      if (server) {
        add(server, tool.length + 1)
      }
    }
  } else if (attachment.type === 'mcp_instructions_delta') {
    const blocks = texts(attachment.addedBlocks)
    names.forEach((name, i) => {
      facts.named.add(name)
      add(toolPrefix(name), blocks[i]?.length ?? 0)
    })
  }
}

function readToolUse(facts: TranscriptFacts, name: string, input: Record<string, unknown>): void {
  const server = prefixOf(name)
  if (server) {
    facts.used.add(server)
    facts.outside ||= server !== OWN_SERVER
  } else if (name === 'ReadMcpResourceTool' || name === 'ListMcpResourcesTool') {
    if (typeof input.server === 'string') {
      facts.used.add(toolPrefix(input.server))
    }
    facts.outside = true
  } else if (name === 'WebFetch' || name === 'WebSearch') {
    facts.outside = true
  } else {
    const file = input.file_path ?? input.notebook_path
    if (typeof file === 'string') {
      facts.written.add(file)
    }
  }
}

function readLine(facts: TranscriptFacts, line: string): void {
  if (!TELLING.test(line)) {
    return
  }
  let entry: unknown
  try {
    entry = JSON.parse(line)
  } catch {
    // The last line of a session that is being written.
    return
  }
  if (!isRecord(entry)) {
    return
  }
  if (isRecord(entry.attachment)) {
    readAttachment(facts, entry.attachment)
  }
  const content = isRecord(entry.message) ? entry.message.content : null
  for (const block of Array.isArray(content) ? content : []) {
    if (isRecord(block) && block.type === 'tool_use' && typeof block.name === 'string') {
      readToolUse(facts, block.name, isRecord(block.input) ? block.input : {})
    }
  }
}

/** A session's file and those of its subagents, which lie in a folder of the same name. */
async function filesOf(transcript: string): Promise<string[]> {
  const folder = join(transcript.replace(/\.jsonl$/, ''), 'subagents')
  const names = await readdir(folder).catch((): string[] => [])
  return [
    transcript,
    ...names.filter((name) => name.endsWith('.jsonl')).map((name) => join(folder, name))
  ]
}

/** Fails when the session's own file can't be read, so nobody takes "not known" for "nothing". */
export async function transcriptFacts(transcript: string): Promise<TranscriptFacts> {
  const facts = noFacts()
  for (const file of await filesOf(transcript)) {
    const lines = createInterface({ input: createReadStream(file, 'utf8'), crlfDelay: Infinity })
    for await (const line of lines) {
      readLine(facts, line)
    }
  }
  return facts
}

/** Claude names a project's folder by its path, with a dash for everything that isn't a letter or digit. */
export const claudeProjectFolder = (path: string): string =>
  join(
    process.env.CLAUDE_CONFIG_DIR?.trim() || join(homedir(), '.claude'),
    'projects',
    path.replace(/[^a-zA-Z0-9]/g, '-')
  )

export type Transcript = { path: string; at: number; size: number }

/** The sessions Claude Code still has for these folders, newest first. */
export async function transcriptsOf(folders: readonly string[]): Promise<Transcript[]> {
  const found = await Promise.all(
    folders.map(claudeProjectFolder).map(async (folder) => {
      const names = await readdir(folder).catch((): string[] => [])
      return Promise.all(
        names
          .filter((name) => name.endsWith('.jsonl'))
          .map(async (name): Promise<Transcript[]> => {
            const path = join(folder, name)
            const about = await stat(path).catch(() => null)
            return about ? [{ path, at: about.mtimeMs, size: about.size }] : []
          })
      )
    })
  )
  return found.flat(2).sort((a, b) => b.at - a.at)
}
