import {
  GIT_CODES,
  type DiffFile,
  type DiffHunk,
  type DiffLine,
  type GitCode,
  type GitFile,
  type GitStatus
} from './git-tab'

// ---- Reading git's answers

const code = (letter: string): GitCode | null =>
  letter === 'C' ? 'A' : (GIT_CODES.find((known) => known === letter) ?? null)

/** Reads `git status --porcelain=v2 --branch -z`. */
export function parseStatus(text: string): GitStatus {
  const status: GitStatus = {
    branch: null,
    head: null,
    upstream: null,
    ahead: 0,
    behind: 0,
    files: []
  }
  const records = text.split('\0')
  for (let i = 0; i < records.length; i += 1) {
    const record = records[i]
    const parts = record.split(' ')
    const add = (fields: number, file: Partial<GitFile>): void => {
      status.files.push({
        path: parts.slice(fields).join(' '),
        staged: code(parts[1]?.[0] ?? '.'),
        unstaged: code(parts[1]?.[1] ?? '.'),
        untracked: false,
        ...file
      })
    }
    switch (parts[0]) {
      case '#':
        if (parts[1] === 'branch.oid') {
          status.head = parts[2] === '(initial)' ? null : parts[2]
        } else if (parts[1] === 'branch.head') {
          status.branch = parts[2] === '(detached)' ? null : parts[2]
        } else if (parts[1] === 'branch.upstream') {
          status.upstream = parts[2]
        } else if (parts[1] === 'branch.ab') {
          status.ahead = Number(parts[2])
          status.behind = -Number(parts[3])
        }
        break
      case '1':
        add(8, {})
        break
      case '2':
        // The old name is a record of its own.
        i += 1
        add(9, { from: records[i] })
        break
      case 'u':
        add(10, { staged: null, unstaged: 'U' })
        break
      case '?':
        add(1, { staged: null, unstaged: 'A', untracked: true })
        break
    }
  }
  // A branch made from origin/main often tracks that one, which says nothing about its own copy on GitHub.
  if (status.branch && !status.upstream?.endsWith(`/${status.branch}`)) {
    status.ahead = 0
    status.behind = 0
  }
  return status
}

/** owner/name of a GitHub address in any of the forms git accepts; null for other hosts. */
export function gitHubSlug(address: string): string | null {
  const match =
    /^(?:https?:\/\/(?:[^@/]+@)?|ssh:\/\/git@|git@|git:\/\/)github\.com[/:]([^/]+)\/(.+?)(?:\.git)?\/?$/i.exec(
      address.trim()
    )
  return match ? `${match[1]}/${match[2]}` : null
}

// ---- Diffs, and staging some of their lines

export function parseDiff(text: string): DiffFile[] {
  const files: DiffFile[] = []
  let hunk: DiffHunk | null = null
  let old = 0
  let now = 0
  for (const line of text.split('\n')) {
    const file = files.at(-1)
    if (line.startsWith('diff --git ')) {
      const path = /^diff --git a\/(.*) b\/\1$/.exec(line)?.[1]
      files.push({ path: path ?? '', header: [line], hunks: [], binary: false })
      hunk = null
      continue
    }
    if (!file) {
      continue
    }
    const start = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(line)
    if (start) {
      old = Number(start[1])
      now = Number(start[2])
      hunk = { lines: [], oldStart: old, newStart: now }
      file.hunks.push(hunk)
    } else if (!hunk) {
      file.header.push(line)
      file.binary ||= line.startsWith('Binary files ') || line === 'GIT binary patch'
      const named = /^\+\+\+ b\/(.*?)\t?$/.exec(line) ?? /^--- a\/(.*?)\t?$/.exec(line)
      file.path ||= named?.[1] ?? ''
    } else if (line[0] === '+') {
      hunk.lines.push({ kind: 'add', text: line.slice(1), old: null, now: now++ })
    } else if (line[0] === '-') {
      hunk.lines.push({ kind: 'del', text: line.slice(1), old: old++, now: null })
    } else if (line[0] === ' ') {
      hunk.lines.push({ kind: 'same', text: line.slice(1), old: old++, now: now++ })
    } else if (line[0] === '\\') {
      const last = hunk.lines.at(-1)
      if (last) {
        last.noBreak = true
      }
    }
  }
  return files
}

/** A changed line's name in a selection: hunk and place in it. */
export const lineKey = (hunk: number, line: number): string => `${hunk}:${line}`

/** A file's last line without a line break gets one when the chosen lines put another line after it. Git would
 *  join the two otherwise. `made` is the side the patch makes. */
function breakLines(lines: DiffLine[], made: 'add' | 'del'): DiffLine[] {
  const last = lines.findLastIndex(({ kind }) => kind === 'same' || kind === made)
  return lines.flatMap((line, i): DiffLine[] => {
    if (!line.noBreak || i >= last || (line.kind !== 'same' && line.kind !== made)) {
      return [line]
    }
    const broken = { ...line, kind: made, noBreak: false }
    const before = { ...line, kind: made === 'add' ? 'del' : 'add' } as const
    return line.kind === made ? [broken] : made === 'add' ? [before, broken] : [broken, before]
  })
}

/** A patch with only the chosen lines of a file's diff, or null when none of them is a change.
 *  `undo` is for a patch that will be applied backwards: to unstage, or to discard. */
export function patchOf(file: DiffFile, chosen: ReadonlySet<string>, undo: boolean): string | null {
  const hunks = file.hunks.flatMap((hunk, h) => {
    const taken = hunk.lines.map((line, i) => line.kind !== 'same' && chosen.has(lineKey(h, i)))
    if (!taken.includes(true)) {
      return []
    }
    // A change that is not chosen must look like it is not there, on the side the patch is applied to.
    const stays = undo ? 'add' : 'del'
    const lines = breakLines(
      hunk.lines.flatMap((line, i): DiffLine[] =>
        taken[i] || line.kind === 'same'
          ? [line]
          : line.kind === stays
            ? [{ ...line, kind: 'same' }]
            : []
      ),
      undo ? 'del' : 'add'
    )
    const size = (side: 'add' | 'del'): number =>
      lines.filter(({ kind }) => kind === 'same' || kind === side).length
    const at = (start: number, n: number): string =>
      `${n === 0 ? Math.max(0, start - 1) : start},${n}`
    const mark = { same: ' ', add: '+', del: '-' }
    return [
      `@@ -${at(hunk.oldStart, size('del'))} +${at(hunk.newStart, size('add'))} @@`,
      ...lines.flatMap(({ kind, text, noBreak }) => [
        `${mark[kind]}${text}`,
        ...(noBreak ? ['\\ No newline at end of file'] : [])
      ])
    ]
  })
  return hunks.length > 0 ? `${[...headerFor(file, chosen, undo), ...hunks].join('\n')}\n` : null
}

/** Taking back part of a new file, or staging part of a deleted one, leaves a file: git must see a plain change. */
function headerFor(file: DiffFile, chosen: ReadonlySet<string>, undo: boolean): string[] {
  const gone = undo ? 'new file mode ' : 'deleted file mode '
  const whole = changedLines(file).every((key) => chosen.has(key))
  if (whole || !file.header.some((line) => line.startsWith(gone))) {
    return file.header
  }
  const side = undo ? '--- ' : '+++ '
  const [from, to] = undo ? ['+++ b/', '--- a/'] : ['--- a/', '+++ b/']
  const path = file.header.find((line) => line.startsWith(from))?.slice(from.length) ?? file.path
  return file.header
    .filter((line) => !line.startsWith(gone) && !line.startsWith('index '))
    .map((line) => (line.startsWith(side) ? `${to}${path}` : line))
}

/** Every changed line of one hunk, or of the whole file. */
export const changedLines = (file: DiffFile, only?: number): string[] =>
  file.hunks.flatMap((hunk, h) =>
    only === undefined || only === h
      ? hunk.lines.flatMap(({ kind }, i) => (kind === 'same' ? [] : [lineKey(h, i)]))
      : []
  )
