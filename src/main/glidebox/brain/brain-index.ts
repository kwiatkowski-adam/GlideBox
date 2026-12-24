// The search index: a cache of what is on disk, thrown away and rebuilt whenever it can't be used.
import { mkdirSync, rmSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { brainLinks, parseBrainNote } from '../../../shared/glidebox/brain/brain-note'
import type { BrainItem, BrainItemKind } from '../../../shared/glidebox/brain/brain-types'
import { summarizeSkillMarkdown } from '../../../shared/skills/discovery/skill-metadata'
import SyncDatabase from '../../sqlite/sync-database'
import type { BrainFindings, BrainScope, BrainSource } from './brain-sources'
import { docSections, firstProse, questionWords, roughTokens, searchable } from './brain-words'

// Part of the name, so two versions of the app never rebuild each other's index.
const FILE = 'index-v2.sqlite'
const FILES_AT_ONCE = 40

const SCHEMA = `
  create table if not exists files(path text, scope text, kind text, stamp text, primary key(path, scope)) without rowid;
  create table if not exists items(id integer primary key, path text, scope text, kind text, ref text, title text, line text, tokens integer);
  create index if not exists items_by_path on items(path, scope);
  create index if not exists items_by_ref on items(ref);
  create table if not exists links(path text, scope text, target text);
  create index if not exists links_by_path on links(path, scope);
  create virtual table if not exists cards using fts5(name, line, body, content='', contentless_delete=1, tokenize='porter unicode61');
  create virtual table if not exists docs using fts5(name, line, body, content='', contentless_delete=1, tokenize='porter unicode61');
`

type Row = Omit<BrainItem, 'changed'> & { id: number; scope: BrainScope }
export type BrainHit = BrainItem & {
  scope: BrainScope
  /** How well title and description alone match; 0 when only the text does. */
  score: number
}

type Entry = Omit<Row, 'id' | 'path' | 'scope'> & { body: string }

const tableOf = (kind: BrainItemKind): 'cards' | 'docs' =>
  kind === 'doc' || kind === 'record' ? 'docs' : 'cards'

/** What a file adds to the index: one entry, or one for each part of a document. */
function entriesOf(source: BrainSource, text: string): Entry[] {
  const { kind, ref } = source
  if (kind === 'note' || kind === 'record') {
    const note = parseBrainNote(ref.slice(kind.length + 1), text, new Date(0).toISOString())
    return note?.status === 'active'
      ? [
          {
            kind,
            ref,
            title: note.title,
            line: note.description,
            tokens: roughTokens(note.body),
            body: note.body
          }
        ]
      : []
  }
  if (kind !== 'doc') {
    const head = source.title === undefined ? summarizeSkillMarkdown(text) : null
    const title = source.title ?? head?.name ?? ref.slice(ref.indexOf(':') + 1)
    const line = source.line ?? head?.description ?? firstProse(text)
    return [{ kind, ref, title, line, tokens: roughTokens(text), body: text }]
  }
  const sections = docSections(text)
  const page =
    sections.find((section) => section.title)?.title ?? ref.slice(ref.lastIndexOf('/') + 1)
  return sections.map((section) => ({
    kind,
    ref: sections.length === 1 ? ref : `${ref}#${section.slug}`,
    title: section.title && section.title !== page ? `${page} › ${section.title}` : page,
    line: firstProse(section.text),
    tokens: roughTokens(section.text),
    body: section.text
  }))
}

export class BrainIndex {
  private readonly db: InstanceType<typeof SyncDatabase>

  constructor(home: string) {
    this.db = open(join(home, '.cache'))
  }

  /** Also keeps two processes from changing notes at once. */
  readonly lock = <T>(work: () => T): T => {
    this.db.exec('begin immediate')
    try {
      const result = work()
      this.db.exec('commit')
      return result
    } catch (error) {
      this.db.exec('rollback')
      throw error
    }
  }

  private drop(path: string, scope: string): void {
    const rows = this.db
      .prepare('select id, kind from items where path = ? and scope = ?')
      .all(path, scope)
    for (const row of rows) {
      const { id, kind } = row as Pick<Row, 'id' | 'kind'>
      this.db.prepare(`delete from ${tableOf(kind)} where rowid = ?`).run(id)
    }
    for (const table of ['items', 'links', 'files']) {
      this.db.prepare(`delete from ${table} where path = ? and scope = ?`).run(path, scope)
    }
  }

  private add(source: BrainSource, text: string): void {
    this.drop(source.path, source.scope)
    for (const entry of entriesOf(source, text)) {
      const { lastInsertRowid } = this.db
        .prepare(
          'insert into items(path, scope, kind, ref, title, line, tokens) values(?, ?, ?, ?, ?, ?, ?)'
        )
        .run(
          source.path,
          source.scope,
          entry.kind,
          entry.ref,
          entry.title,
          entry.line,
          entry.tokens
        )
      this.db
        .prepare(`insert into ${tableOf(entry.kind)}(rowid, name, line, body) values(?, ?, ?, ?)`)
        .run(
          lastInsertRowid,
          searchable(entry.title.replace(/[-_:]/g, ' ')),
          searchable(entry.line),
          searchable(entry.body)
        )
    }
    for (const target of brainLinks(text)) {
      this.db.prepare('insert into links values(?, ?, ?)').run(source.path, source.scope, target)
    }
    this.db
      .prepare('insert into files values(?, ?, ?, ?)')
      .run(source.path, source.scope, source.kind, source.stamp)
  }

  /** Takes in what changed and drops what is gone, in the scopes that were looked through. */
  async update({ scopes, sources, unknown }: BrainFindings): Promise<void> {
    const key = (file: { path: string; scope: string }): string => `${file.scope}\0${file.path}`
    const known = new Map(
      scopes
        .flatMap((scope) => this.db.prepare('select * from files where scope = ?').all(scope))
        .map(
          (row) => row as { path: string; scope: BrainScope; kind: BrainItemKind; stamp: string }
        )
        .map((row) => [key(row), row])
    )
    const changed = sources.filter((source) => known.get(key(source))?.stamp !== source.stamp)
    const kept = new Set(sources.map(key))
    const gone = [...known.values()].filter(
      (file) => !kept.has(key(file)) && !unknown.includes(file.kind)
    )
    if (gone.length > 0) {
      this.lock(() => gone.forEach((file) => this.drop(file.path, file.scope)))
    }
    // In small steps: the app's main process does this too, and must stay responsive.
    for (let i = 0; i < changed.length; i += FILES_AT_ONCE) {
      const batch = changed.slice(i, i + FILES_AT_ONCE)
      const texts = await Promise.all(
        batch.map((source) => readFile(source.path, 'utf8').catch((): null => null))
      )
      this.lock(() =>
        batch.forEach((source, n) => {
          const text = texts[n]
          if (text !== null) {
            this.add(source, text)
          }
        })
      )
    }
  }

  private ranked(
    table: 'cards' | 'docs',
    weights: string,
    match: string,
    scopes: readonly BrainScope[],
    kind?: BrainItemKind
  ): (Row & { score: number })[] {
    const rows = this.db
      .prepare(
        `select items.*, -bm25(${table}, ${weights}) score from ${table} join items on items.id = ${table}.rowid
         where ${table} match ? and scope in (${scopes.map(() => '?').join(', ')})
         ${kind ? 'and kind = ?' : ''} order by score desc limit 12`
      )
      .all(match, ...scopes, ...(kind ? [kind] : []))
    return rows as (Row & { score: number })[]
  }

  /** Two rankings, by description and by everything, merged by place: neither alone finds as much. */
  search(
    table: 'cards' | 'docs',
    question: string,
    scopes: readonly BrainScope[],
    /** Only these, so others can't crowd them out. */
    kind?: BrainItemKind
  ): BrainHit[] {
    const words = questionWords(question)
    if (words.length === 0) {
      return []
    }
    const match = words.map((word) => `"${word}"`).join(' OR ')
    const heads = this.ranked(table, '1, 1, 0', match, scopes, kind)
    const whole = this.ranked(table, '1, 1, 1', match, scopes, kind)
    const merged = new Map<number, { row: Row; rank: number }>()
    for (const list of [heads, whole]) {
      list.forEach((row, place) => {
        const rank = (merged.get(row.id)?.rank ?? 0) + 1 / (20 + place)
        merged.set(row.id, { row, rank })
      })
    }
    const scores = new Map(heads.map((row) => [row.id, row.score]))
    return [...merged.values()]
      .sort((a, b) => b.rank - a.rank)
      .map(({ row: { id, ...item } }) => ({ ...item, score: scores.get(id) ?? 0 }))
  }

  /** How many skills, notes and memories there are, of every project. */
  cards(): number {
    const row = this.db
      .prepare("select count(*) n from items where kind not in ('doc', 'record')")
      .get()
    return (row as { n: number }).n
  }

  /** The item a ref names; the nearest place wins when two share a name. */
  find(ref: string, scopes: readonly BrainScope[]): (BrainItem & { scope: BrainScope }) | null {
    for (const scope of [...scopes].toReversed()) {
      const row = this.db.prepare('select * from items where ref = ? and scope = ?').get(ref, scope)
      if (row) {
        const { id: _id, ...item } = row as Row
        return item
      }
    }
    return null
  }

  items(scopes: readonly BrainScope[]): (BrainItem & { scope: BrainScope })[] {
    return scopes
      .flatMap((scope) =>
        this.db.prepare('select * from items where scope = ? order by title').all(scope)
      )
      .map((row) => {
        const { id: _id, ...item } = row as Row
        return item
      })
  }

  links(scopes: readonly BrainScope[]): { path: string; target: string }[] {
    return scopes.flatMap(
      (scope) =>
        this.db.prepare('select path, target from links where scope = ?').all(scope) as {
          path: string
          target: string
        }[]
    )
  }

  /** Drops the documents of worktrees and folders that are gone. */
  prune(exists: (folder: string) => boolean): void {
    const rows = this.db.prepare("select distinct scope from files where scope like 'd:%'").all()
    const gone = rows
      .map((row) => (row as { scope: string }).scope)
      .filter((scope) => !exists(scope.slice(2)))
    for (const scope of gone) {
      const files = this.db.prepare('select path from files where scope = ?').all(scope)
      this.lock(() => files.forEach((file) => this.drop((file as { path: string }).path, scope)))
    }
  }

  close(): void {
    this.db.close()
  }
}

function open(folder: string): InstanceType<typeof SyncDatabase> {
  const path = join(folder, FILE)
  for (const attempt of [path, path, ':memory:']) {
    let db: InstanceType<typeof SyncDatabase> | undefined
    try {
      if (attempt !== ':memory:') {
        mkdirSync(folder, { recursive: true, mode: 0o700 })
      }
      db = new SyncDatabase(attempt, { timeout: 5_000 })
      db.exec('pragma journal_mode = wal; pragma synchronous = normal;')
      db.exec(SCHEMA)
      db.prepare('select count(*) from items').get()
      return db
    } catch (error) {
      if (attempt === ':memory:') {
        throw error
      }
      db?.close()
      // Busy is not broken: another process is using it, so it is never removed under it.
      if (!/busy|locked/i.test(String(error))) {
        for (const end of ['', '-wal', '-shm']) {
          rmSync(path + end, { force: true })
        }
      }
    }
  }
  throw new Error('The Brain index could not be opened.')
}
