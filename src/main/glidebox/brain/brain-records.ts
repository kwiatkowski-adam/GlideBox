// What sessions said of their work when their history was shortened: history for the next agent, not truth.
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import {
  brainSlug,
  formatBrainNote,
  parseBrainNote
} from '../../../shared/glidebox/brain/brain-note'
import type { BrainNote } from '../../../shared/glidebox/brain/brain-types'
import { redactSecretLike } from '../../../shared/crash-reporting/crash-report-redaction'
import { writeSecureFile } from '../../../shared/secure-storage/secure-file'
import { fileMark, insideRoot, names } from './brain-files'
import { real } from './brain-place'
import { firstProse } from './brain-words'

const KEPT = 200
const KEPT_MONTHS = 6
const MAX_BODY = 40_000
const MAX_FILES = 40
/** `<day>-<title>-<session>`: only files named so are ever removed. */
const NAME = /^(\d{4}-\d{2}-\d{2})-[\p{L}\p{M}\p{N}_-]+-([0-9a-f]{8})$/u
const PROJECT = /^[\p{L}\p{M}\p{N}_-]+$/u

export type BrainRecordDraft = {
  session: string
  by: string
  summary: string
  /** Full paths of what the session changed. */
  written: Iterable<string>
  outside: boolean
}

/** The part of Claude Code's summary that is meant to be kept. */
const kept = (summary: string): string =>
  (
    /<summary>([\s\S]*?)(?:<\/summary>|$)/.exec(summary)?.[1] ??
    summary.replace(/<analysis>[\s\S]*?(?:<\/analysis>|$)/g, '')
  ).trim()

/** What was asked for, which names the work better than the summary's first line. */
function subject(body: string): string {
  const asked = /primary request and intent[:*\s]*\n([\s\S]*?)(?=\n\s*(?:#+\s*)?\d+\.\s|$)/i.exec(
    body
  )?.[1]
  return firstProse(asked ?? '') || firstProse(body)
}

/** The files a record rests on, each with the hash it had then. */
export const recordFiles = ({ extra }: Pick<BrainNote, 'extra'>): Record<string, string> =>
  typeof extra.files === 'object' && extra.files !== null
    ? Object.fromEntries(
        Object.entries(extra.files).filter(
          (file): file is [string, string] => typeof file[1] === 'string'
        )
      )
    : {}

export class BrainRecords {
  constructor(private readonly home: string) {}

  private folder(project: string): string {
    if (!PROJECT.test(project)) {
      throw new Error(`There is no project called ${project}.`)
    }
    return join(this.home, 'projects', project, 'records')
  }

  /** Only ids shaped like one reach the disk. */
  path(id: string): string {
    const [project, name, ...more] = id.split('/')
    if (more.length > 0 || !NAME.test(name ?? '')) {
      throw new Error(`There is no record called ${id}.`)
    }
    return join(this.folder(project), `${name}.md`)
  }

  /** Newest first. */
  names(project: string): string[] {
    return names(this.folder(project))
      .filter((file) => file.endsWith('.md'))
      .map((file) => file.slice(0, -3))
      .filter((name) => NAME.test(name))
      .sort()
      .toReversed()
  }

  get(id: string): BrainNote | null {
    const path = this.path(id)
    return existsSync(path) ? parseBrainNote(id, readFileSync(path, 'utf8'), '') : null
  }

  list(project: string): BrainNote[] {
    return this.names(project).flatMap((name) => this.get(`${project}/${name}`) ?? [])
  }

  /** The newest record of a session, in any project. */
  ofSession(session: string): BrainNote | null {
    const end = `-${sessionMark(session)}`
    for (const project of names(join(this.home, 'projects')).filter((name) => PROJECT.test(name))) {
      const name = this.names(project).find((one) => one.endsWith(end))
      if (name) {
        return this.get(`${project}/${name}`)
      }
    }
    return null
  }

  /** One for each session: a later summary takes the place of the one before. Call it under the lock. */
  save(project: string, root: string, draft: BrainRecordDraft): BrainNote | null {
    const body = redactSecretLike(kept(draft.summary)).trim().slice(0, MAX_BODY)
    const title = subject(body).slice(0, 120).trim()
    if (!title) {
      return null
    }
    const files: Record<string, string> = {}
    for (const file of draft.written) {
      const inside = insideRoot(root, real(file))
      const mark = inside && fileMark(root, inside)
      if (inside && mark && Object.keys(files).length < MAX_FILES) {
        files[inside] = mark
      }
    }
    const now = new Date().toISOString()
    const end = sessionMark(draft.session)
    const name = `${now.slice(0, 10)}-${brainSlug(title)}-${end}`
    const id = `${project}/${name}`
    const old = this.names(project).filter((one) => one.endsWith(`-${end}`))
    const record: BrainNote = {
      id,
      title,
      description: `Work of ${[now.slice(0, 10), ...Object.keys(files).slice(0, 5)].join(', ')}`,
      kind: 'fact',
      // A person who let this session's record through did not see what it says now.
      status: draft.outside ? 'review' : 'active',
      forEveryone: false,
      outside: draft.outside,
      by: draft.by,
      session: draft.session,
      evidence: null,
      created: now,
      checked: now,
      body,
      extra: { files }
    }
    writeSecureFile(this.path(id), formatBrainNote(record), { durable: 'compatible' })
    for (const one of old.filter((before) => before !== name)) {
      this.remove(`${project}/${one}`)
    }
    this.tidy(project)
    return record
  }

  private tidy(project: string): void {
    const oldest = new Date()
    oldest.setMonth(oldest.getMonth() - KEPT_MONTHS)
    const limit = oldest.toISOString().slice(0, 10)
    this.names(project).forEach((name, i) => {
      if (i >= KEPT || name.slice(0, 10) < limit) {
        this.remove(`${project}/${name}`)
      }
    })
  }

  /** Lets agents read a record that waits for a person. */
  accept(id: string): void {
    const record = this.get(id)
    if (!record) {
      throw new Error(`There is no record called ${id}.`)
    }
    writeSecureFile(this.path(id), formatBrainNote({ ...record, status: 'active' }), {
      durable: 'compatible'
    })
  }

  /** For good: a summary may hold private things, so no copy stays in the history. */
  remove(id: string): void {
    rmSync(this.path(id), { force: true })
  }
}

const sessionMark = (session: string): string =>
  createHash('sha256').update(session).digest('hex').slice(0, 8)
