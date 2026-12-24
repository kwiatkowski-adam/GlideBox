// Whether the files something rests on are still what they were.
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { isAbsolute, relative, resolve, sep } from 'node:path'
import type { BrainNote } from '../../../shared/glidebox/brain/brain-types'

/** Bigger files are not hashed, as they are not indexed either. */
const MAX_BYTES = 512 * 1024

/** What is in a folder; nothing when there is none. */
export function names(folder: string): string[] {
  try {
    return readdirSync(folder)
  } catch {
    return []
  }
}

/** The file an evidence line names, without a line number; null when it names something else. */
export function evidenceFile(evidence: string | null): string | null {
  const file = evidence?.replace(/:\d+(?:[-:]\d+)?$/, '') ?? ''
  return /^[\p{L}\p{M}\p{N}_@./\\-]+\.\w+$/u.test(file) ? file : null
}

/** `file` as a path inside `root` with forward slashes; null when it lies outside. */
export function insideRoot(root: string, file: string): string | null {
  const path = relative(root, resolve(root, file))
  return path === '' || path === '..' || path.startsWith(`..${sep}`) || isAbsolute(path)
    ? null
    : path.split(sep).join('/')
}

/** A short hash of a text file in `root`, the same for every kind of line ending; null when there is none. */
export function fileMark(root: string, file: string): string | null {
  const inside = insideRoot(root, file)
  if (inside === null) {
    return null
  }
  try {
    const path = resolve(root, inside)
    const about = statSync(path)
    if (!about.isFile() || about.size > MAX_BYTES) {
      return null
    }
    const text = readFileSync(path, 'utf8').replace(/\r\n?/g, '\n')
    return createHash('sha256').update(text).digest('hex').slice(0, 16)
  } catch {
    return null
  }
}

/** Those of `marks` that hold something else now. A file that is gone is another problem. */
export function changedFiles(root: string, marks: Readonly<Record<string, string>>): string[] {
  return Object.entries(marks).flatMap(([file, mark]) => {
    const now = fileMark(root, file)
    return now !== null && now !== mark ? [file] : []
  })
}

/** The header with the hash of the file that proves the note, as it is now; without one when there is none. */
export function withEvidence(extra: BrainNote['extra'], evidence: string | null, root: string) {
  const { evidenceHash: _old, ...rest } = extra
  const file = evidenceFile(evidence)
  const mark = file && fileMark(root, file)
  return mark ? { ...rest, evidenceHash: mark } : rest
}
