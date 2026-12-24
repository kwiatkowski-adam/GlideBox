// The notes on disk: plain markdown files. Every change keeps both sides, so any of them can be undone.
import { randomBytes } from 'node:crypto'
import { appendFileSync, existsSync, mkdirSync, readFileSync, rmSync, statSync } from 'node:fs'
import { join } from 'node:path'
import {
  brainSlug,
  formatBrainNote,
  parseBrainNote
} from '../../../shared/glidebox/brain/brain-note'
import type {
  BrainChange,
  BrainNote,
  BrainNoteDraft,
  BrainProject
} from '../../../shared/glidebox/brain/brain-types'
import { redactSecretLike } from '../../../shared/crash-reporting/crash-report-redaction'
import { writeSecureFile } from '../../../shared/secure-storage/secure-file'
import { names, withEvidence } from './brain-files'
import { readBrainChange, recordBrainChange } from './brain-history'
import type { BrainPlace } from './brain-place'
import { BrainRecords, type BrainRecordDraft } from './brain-records'

const NOTE_ID = /^[\p{L}\p{M}\p{N}_-]+\/[\p{L}\p{M}\p{N}_-]+$/u
const MAX_BODY = 20_000

/** Runs `work` while no other GlideBox process changes notes. */
export type BrainLock = <T>(work: () => T) => T

const cleanLine = (text: string): string => redactSecretLike(text).replace(/\s+/g, ' ').trim()

export class BrainNotes {
  readonly records: BrainRecords

  constructor(
    readonly home: string,
    private readonly lock: BrainLock
  ) {
    this.records = new BrainRecords(home)
  }

  /** Keeps something for a project that is not a note; the project is on record from then on. */
  inProject<T>(place: BrainPlace, work: (project: string) => T): T {
    return this.lock(() => {
      const project = this.projectOf(place)
      this.nameProject(place, project)
      return work(project)
    })
  }

  /** Keeps what a session said of its work, for this project only. */
  record(place: BrainPlace, draft: BrainRecordDraft): BrainNote | null {
    return this.inProject(place, (project) => this.records.save(project, place.root, draft))
  }

  /** Only ids shaped like one reach the disk, so no id leads out of the Brain. */
  path(id: string): string {
    if (!NOTE_ID.test(id)) {
      throw new Error(`There is no note called ${id}.`)
    }
    const [project, slug] = id.split('/')
    return project === 'global'
      ? join(this.home, 'global', `${slug}.md`)
      : join(this.home, 'projects', project, `${slug}.md`)
  }

  private raw(id: string): string | null {
    try {
      return readFileSync(this.path(id), 'utf8')
    } catch (error) {
      if (error instanceof Error && 'code' in error && error.code === 'ENOENT') {
        return null
      }
      throw error
    }
  }

  /** The note, or null when it is gone or its header can't be read. */
  get(id: string): BrainNote | null {
    const text = this.raw(id)
    return text === null
      ? null
      : parseBrainNote(id, text, statSync(this.path(id)).mtime.toISOString())
  }

  /** Every note id in `project` (`global`, or a project's id). */
  ids(project: string): string[] {
    const folder = project === 'global' ? 'global' : join('projects', project)
    return names(join(this.home, folder))
      .filter((name) => name.endsWith('.md') && name !== 'index.md')
      .map((name) => `${project}/${name.slice(0, -3)}`)
      .filter((id) => NOTE_ID.test(id))
  }

  projects(): BrainProject[] {
    return names(join(this.home, 'projects')).flatMap((id) => {
      const about = this.about(id)
      return about ? [{ id, ...about, notes: this.ids(id).length }] : []
    })
  }

  private about(project: string): { name: string; root: string; remote?: string | null } | null {
    try {
      const read = JSON.parse(
        readFileSync(join(this.home, 'projects', project, 'project.json'), 'utf8')
      )
      return typeof read?.name === 'string' && typeof read.root === 'string' ? read : null
    } catch {
      return null
    }
  }

  /** The place's project in the Brain. A repo that moved keeps the one it had. */
  projectOf(place: BrainPlace): string {
    if (!place.remote || existsSync(join(this.home, 'projects', place.project))) {
      return place.project
    }
    const moved = names(join(this.home, 'projects')).find((id) => {
      const about = this.about(id)
      return about?.remote === place.remote && !existsSync(about.root)
    })
    return moved ?? place.project
  }

  private nameProject(place: BrainPlace, project: string): void {
    const about = this.about(project)
    if (about?.root !== place.repo) {
      const { name, repo: root, remote } = place
      writeSecureFile(
        join(this.home, 'projects', project, 'project.json'),
        `${JSON.stringify({ name, root, remote }, null, 2)}\n`
      )
    }
  }

  /** Writes the files of one change and records both sides. The record comes first: a crash loses no text. */
  private change(
    action: BrainChange['action'],
    by: string,
    files: readonly { note: string; after: string | null }[]
  ): BrainChange {
    const at = new Date().toISOString()
    const change: BrainChange = {
      id: `${at.replace(/[:.]/g, '-')}-${randomBytes(4).toString('hex')}`,
      at,
      by,
      action,
      files: files.map(({ note, after }) => ({ note, before: this.raw(note), after }))
    }
    recordBrainChange(this.home, change)
    for (const { note, after } of files) {
      if (after === null) {
        rmSync(this.path(note), { force: true })
      } else {
        writeSecureFile(this.path(note), after, { durable: 'compatible' })
      }
    }
    this.describe(change)
    return change
  }

  /** `index.md` and `log.md` are for people and other tools; the Brain never reads them back. */
  private describe(change: BrainChange): void {
    try {
      appendFileSync(
        join(this.home, 'log.md'),
        `- ${change.at} ${change.by}: ${change.action} ${change.files.map((file) => `[[${file.note}]]`).join(', ')}\n`,
        { mode: 0o600 }
      )
      for (const project of new Set(change.files.map((file) => file.note.split('/')[0]))) {
        const lines = this.ids(project).flatMap((id) => {
          const note = this.get(id)
          return note?.status === 'active'
            ? [`- [[${id.split('/')[1]}|${note.title}]]: ${note.description}`]
            : []
        })
        const folder = project === 'global' ? 'global' : join('projects', project)
        writeSecureFile(
          join(this.home, folder, 'index.md'),
          `# Notes\n\n${lines.sort().join('\n')}\n`
        )
      }
    } catch (error) {
      console.warn('[glidebox] the Brain could not update its index page', error)
    }
  }

  private freeId(project: string, title: string): string {
    const slug = brainSlug(redactSecretLike(title))
    let id = `${project}/${slug}`
    for (let n = 2; existsSync(this.path(id)); n++) {
      id = `${project}/${slug}-${n}`
    }
    return id
  }

  /** Saves a new note, or with `update` the next version of one that is there. */
  save(place: BrainPlace, draft: BrainNoteDraft, update?: string): BrainNote {
    const title = cleanLine(draft.title).slice(0, 120)
    const description = cleanLine(draft.description).slice(0, 300)
    const body = redactSecretLike(draft.body).trim()
    if (!title || !description || !body) {
      throw new Error('A note needs a title, a one-line description and a text.')
    }
    if (body.length > MAX_BODY) {
      throw new Error(`A note holds one idea, at most ${MAX_BODY} characters. Split it.`)
    }
    mkdirSync(this.home, { recursive: true, mode: 0o700 })
    return this.lock(() => {
      const project = this.projectOf(place)
      const old = update === undefined ? null : this.get(update)
      if (update !== undefined && (!old || ![project, 'global'].includes(update.split('/')[0]))) {
        throw new Error(`There is no note ${update} in this project.`)
      }
      const by = draft.by ?? 'you'
      const evidence = draft.evidence ? cleanLine(draft.evidence).slice(0, 500) : null
      const global = old?.id.startsWith('global/') === true
      // An agent may not rewrite what every project reads; its version goes beside it, to be reviewed.
      const own = old !== null && !(global && by !== 'you')
      const now = new Date().toISOString()
      const note: BrainNote = {
        id: own ? old.id : this.freeId(project, title),
        title,
        description,
        kind: draft.kind,
        status: draft.outside ? 'review' : own ? old.status : 'active',
        forEveryone: draft.forEveryone === true || (own ? old.forEveryone : global),
        outside: draft.outside === true || (own && old.outside),
        by,
        session: draft.session ?? null,
        evidence,
        created: own ? old.created : now,
        checked: now,
        body,
        extra: withEvidence(own ? old.extra : {}, evidence, place.root)
      }
      // What a person let through stays readable while an outside version of it waits.
      if (own && draft.outside && old.status === 'active') {
        note.id = this.freeId(project, title)
        note.extra = { ...note.extra, updates: old.id }
      }
      if (!note.id.startsWith('global/')) {
        this.nameProject(place, project)
      }
      this.change(old && note.id === old.id ? 'edit' : 'save', by, [
        { note: note.id, after: formatBrainNote(note) }
      ])
      return note
    })
  }

  /** The notes a person has yet to decide on. */
  waiting(): BrainNote[] {
    return ['global', ...names(join(this.home, 'projects'))]
      .flatMap((project) => this.ids(project))
      .flatMap((id) => this.get(id) ?? [])
      .filter((note) => note.status === 'review' || note.forEveryone)
  }

  private need(id: string): BrainNote {
    const note = this.get(id)
    if (!note) {
      throw new Error(`There is no note called ${id}.`)
    }
    return note
  }

  /** `accept` lets agents read it here, `share` in every project; `decline` turns down what was asked. */
  decide(id: string, decision: 'accept' | 'share' | 'decline', by = 'you'): BrainNote | null {
    return this.lock(() => {
      const note = this.need(id)
      const settled: BrainNote = { ...note, status: 'active', forEveryone: false }
      if (decision === 'decline') {
        const drop = note.status === 'review'
        this.change('decline', by, [{ note: id, after: drop ? null : formatBrainNote(settled) }])
        return drop ? null : settled
      }
      const { updates, ...extra } = note.extra
      const target = typeof updates === 'string' && this.raw(updates) !== null ? updates : null
      const moves = decision === 'share' && !id.startsWith('global/')
      const to =
        moves && !target?.startsWith('global/') ? this.freeId('global', note.title) : (target ?? id)
      const next = { ...settled, id: to, extra }
      this.change(decision, by, [
        { note: to, after: formatBrainNote(next) },
        ...(to === id ? [] : [{ note: id, after: null }])
      ])
      return next
    })
  }

  remove(id: string, by = 'you'): void {
    this.lock(() => {
      if (this.raw(id) === null) {
        throw new Error(`There is no note called ${id}.`)
      }
      return this.change('delete', by, [{ note: id, after: null }])
    })
  }

  /** Says the note still holds today, with the file that proves it as it is in `root`. */
  confirm(id: string, root?: string): void {
    this.lock(() => {
      const old = this.need(id)
      const from = root ?? this.about(id.split('/')[0])?.root
      const note: BrainNote = {
        ...old,
        checked: new Date().toISOString(),
        extra: from ? withEvidence(old.extra, old.evidence, from) : old.extra
      }
      return this.change('confirm', 'you', [{ note: id, after: formatBrainNote(note) }])
    })
  }

  /** Puts back what a change replaced. Refuses when a file has changed since, so nothing newer is lost. */
  undo(id: string, by = 'you'): BrainChange {
    return this.lock(() => {
      const change = readBrainChange(this.home, id)
      if (!change) {
        throw new Error('That change is no longer in the history.')
      }
      const newer = change.files.find((file) => this.raw(file.note) !== file.after)
      if (newer) {
        throw new Error(`${newer.note} has changed since. Undo the newer change first.`)
      }
      return this.change(
        'undo',
        by,
        change.files.map(({ note, before }) => ({ note, after: before }))
      )
    })
  }
}
