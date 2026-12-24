// The Brain: finds, opens and remembers for every agent, on the computer the agent runs on.
import { existsSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, isAbsolute, join, resolve } from 'node:path'
import type {
  BrainGraph,
  BrainItem,
  BrainNote,
  BrainNoteDraft,
  BrainPage,
  BrainProblem
} from '../../../shared/glidebox/brain/brain-types'
import { linkTargets } from '../../../shared/glidebox/brain/brain-links'
import { changedFiles, evidenceFile } from './brain-files'
import { BrainIndex, type BrainHit } from './brain-index'
import { BrainNotes } from './brain-notes'
import { brainPlace, type BrainPlace } from './brain-place'
import { recordFiles } from './brain-records'
import { findBrainSources, type BrainScope } from './brain-sources'
import { ignoredNotes } from './brain-uses'
import { docSections, hintScore, questionWords, roughTokens } from './brain-words'

export const brainHome = (): string => join(homedir(), '.glidebox', 'brain')

const FRESH_MS = 5_000
const OLD_NOTE_MS = 90 * 24 * 60 * 60_000
const MAX_HINTS = 3
/** Earlier work is history: it may add to what is known, never push it aside. */
const MAX_RECORDS = 2
const IGNORED_FRESH_MS = 10 * 60_000

export class Brain {
  readonly notes: BrainNotes
  private readonly index: BrainIndex
  private readonly updates = new Map<string, { at: number; done: Promise<void> }>()
  private readonly ignored = new Map<string, { at: number; notes: Set<string> }>()

  constructor(readonly home = brainHome()) {
    this.index = new BrainIndex(home)
    this.notes = new BrainNotes(home, this.index.lock)
  }

  place(cwd: string): BrainPlace & { scopes: BrainScope[] } {
    const place = brainPlace(cwd)
    const project = this.notes.projectOf(place)
    return { ...place, project, scopes: ['global', `p:${project}`, `d:${place.root}`] }
  }

  /** Brings the index up to date with the disk; calls close together share one look. */
  refresh(cwd: string, now = false): Promise<void> {
    const place = this.place(cwd)
    const last = this.updates.get(place.root)
    if (last && !now && Date.now() - last.at < FRESH_MS) {
      return last.done
    }
    const done = findBrainSources(place, this.notes)
      .then((found) => this.index.update(found))
      .then(() => this.index.prune(existsSync))
    const update = { at: Date.now(), done }
    this.updates.set(place.root, update)
    done.catch(() => this.updates.delete(place.root))
    return done
  }

  /** Notes agents here keep passing by. Read now and then: the log can be long, and a hint must be quick. */
  private passedBy(project: string): Set<string> {
    const last = this.ignored.get(project)
    if (last && Date.now() - last.at < IGNORED_FRESH_MS) {
      return last.notes
    }
    const notes = ignoredNotes(this.home, project)
    this.ignored.set(project, { at: Date.now(), notes })
    return notes
  }

  /** The files a note or record rests on that hold something else now. */
  private changed(ref: string, root: string): string[] {
    if (ref.startsWith('record:')) {
      const record = this.notes.records.get(ref.slice('record:'.length))
      return record ? changedFiles(root, recordFiles(record)) : []
    }
    // A note for every project names a file of the project it came from.
    const note =
      ref.startsWith('note:') && !ref.startsWith('note:global/')
        ? this.notes.get(ref.slice('note:'.length))
        : null
    const file = note && evidenceFile(note.evidence)
    const mark = note?.extra.evidenceHash
    return file && typeof mark === 'string' ? changedFiles(root, { [file]: mark }) : []
  }

  private marked<T extends BrainItem>(items: readonly T[], root: string): T[] {
    return items.map((item) => {
      const changed = this.changed(item.ref, root)
      return changed.length > 0 ? { ...item, changed } : item
    })
  }

  /** The best skills, notes and memories, and the best parts of documents. */
  async search(cwd: string, question: string, limit = 8): Promise<BrainHit[]> {
    await this.refresh(cwd)
    const { scopes, root } = this.place(cwd)
    const cards = this.index.search('cards', question, scopes)
    let records = 0
    const docs = this.index
      .search('docs', question, scopes)
      .filter(({ kind }) => kind !== 'record' || ++records <= MAX_RECORDS)
    const forDocs = Math.min(
      docs.length,
      Math.max(Math.floor((limit * 3) / 8), limit - cards.length)
    )
    return this.marked([...cards.slice(0, limit - forDocs), ...docs.slice(0, forDocs)], root)
  }

  /** What is worth saying before an agent starts on a prompt: mostly nothing. Reads the index as it is. */
  hints(cwd: string, prompt: string, skip: (item: BrainItem) => boolean = () => false): BrainHit[] {
    // A command's text is for the command.
    if (/^\s*[/!#]/.test(prompt)) {
      return []
    }
    const { scopes, root, project } = this.place(cwd)
    const enough = hintScore(questionWords(prompt).length, this.index.cards())
    const passedBy = this.passedBy(project)
    const hits = this.index
      .search('cards', prompt, scopes)
      .filter((hit) => hit.score >= enough && !passedBy.has(hit.ref) && !skip(hit))
    return this.marked(hits.slice(0, MAX_HINTS), root)
  }

  /** The one note that may explain an error an agent ran into twice. Reads the index as it is. */
  helps(cwd: string, question: string, skip: (item: BrainItem) => boolean): BrainHit | null {
    const { scopes, root } = this.place(cwd)
    const enough = hintScore(questionWords(question).length, this.index.cards())
    const hit = this.index.search('cards', question, scopes, 'note').find((one) => {
      const kind = this.notes.get(one.ref.slice('note:'.length))?.kind
      return one.score >= enough && (kind === 'pitfall' || kind === 'how-to') && !skip(one)
    })
    return hit ? this.marked([hit], root)[0] : null
  }

  async read(cwd: string, ref: string): Promise<BrainPage> {
    await this.refresh(cwd)
    const { scopes, root } = this.place(cwd)
    // A whole document has no entry of its own once it is split; its first part leads to the file.
    const item =
      this.index.find(ref, scopes) ??
      (ref.startsWith('doc:') && !ref.includes('#')
        ? (this.index.items(scopes).find((other) => other.ref.startsWith(`${ref}#`)) ?? null)
        : null)
    if (!item) {
      throw new Error(`Nothing here is called ${ref}. Search again for the right name.`)
    }
    const { scope: _scope, ...found } = item
    const file = readFileSync(item.path, 'utf8')
    const part = ref.split('#')[1]
    const text =
      item.kind === 'note' || item.kind === 'record'
        ? ((item.kind === 'note' ? this.notes : this.notes.records).get(
            ref.slice(item.kind.length + 1)
          )?.body ?? '')
        : part
          ? (docSections(file).find((section) => section.slug === part)?.text ?? file)
          : file
    const [marked] = this.marked([{ ...found, ref }], root)
    return { ...marked, text, tokens: roughTokens(text), folder: dirname(item.path) }
  }

  /** Saves what an agent learned. Says so when a note like it is already there, unless `anyway`. */
  async save(
    cwd: string,
    draft: BrainNoteDraft,
    { update, anyway }: { update?: string; anyway?: boolean } = {}
  ): Promise<{ note: BrainNote } | { twin: BrainItem }> {
    const place = this.place(cwd)
    if (update === undefined && !anyway) {
      await this.refresh(cwd)
      const about = `${draft.title} ${draft.description}`
      const twin = this.index
        .search('cards', about, place.scopes)
        .find((hit) => hit.kind === 'note' && sameWords(about, `${hit.title} ${hit.line}`))
      if (twin) {
        return { twin }
      }
    }
    const note = this.notes.save(place, draft, update?.replace(/^note:/, ''))
    // Agents that run beside this one share the index, so they find the note at once.
    await this.refresh(cwd, true).catch(() => {})
    return { note }
  }

  async items(cwd: string): Promise<BrainItem[]> {
    await this.refresh(cwd)
    return this.index.items(this.place(cwd).scopes)
  }

  /** Every note and what it links to, with the skills and documents that are linked. */
  async graph(cwd: string): Promise<BrainGraph> {
    await this.refresh(cwd)
    const { scopes } = this.place(cwd)
    const items = this.index.items(scopes)
    const nodeOf = new Map<string, BrainGraph['nodes'][number]>()
    const byPath = new Map<string, string>()
    for (const { ref, kind, title, path, scope } of items) {
      const file = kind === 'doc' ? ref.split('#')[0] : ref
      if (!nodeOf.has(file)) {
        const project = scope === 'global' ? null : this.place(cwd).project
        nodeOf.set(file, { ref: file, kind, title: title.split(' › ')[0], project })
        byPath.set(path, file)
      }
    }
    const target = linkTargets(items)
    const links = this.index.links(scopes).flatMap(({ path, target: name }) => {
      const from = byPath.get(path)
      const to = target(name)
      return from && to && from !== to ? [{ from, to }] : []
    })
    const linked = new Set(links.flatMap(({ from, to }) => [from, to]))
    const nodes = [...nodeOf.values()].filter(
      ({ ref, kind }) => kind !== 'record' && (kind !== 'doc' || linked.has(ref))
    )
    return { nodes, links }
  }

  /** What in the notes may need a person. Only says so, never changes anything. */
  async check(cwd: string): Promise<BrainProblem[]> {
    await this.refresh(cwd, true)
    const { scopes, project, root } = this.place(cwd)
    const ids = ['global', project].flatMap((owner) => this.notes.ids(owner))
    const notes = ids.map((id) => ({ id, note: this.notes.get(id) }))
    const target = linkTargets(this.index.items(scopes))
    const paths = new Map(ids.map((id) => [this.notes.path(id), id]))
    const broken = this.index.links(scopes).flatMap(({ path, target: name }): BrainProblem[] => {
      const note = paths.get(path)
      return note && !target(name) ? [{ kind: 'broken-link', note, about: name }] : []
    })
    const each = notes.flatMap(({ id, note }, i): BrainProblem[] => {
      if (!note) {
        return [{ kind: 'unreadable', note: id, about: this.notes.path(id) }]
      }
      const text = `${note.title} ${note.description}`
      const twin = notes
        .slice(i + 1)
        .find(
          (other) => other.note && sameWords(text, `${other.note.title} ${other.note.description}`)
        )
      const file = evidenceFile(note.evidence)
      const gone =
        file &&
        !id.startsWith('global/') &&
        !existsSync(isAbsolute(file) ? file : resolve(root, file))
      return [
        ...(Date.now() - Date.parse(note.checked) > OLD_NOTE_MS
          ? [{ kind: 'old' as const, note: id, about: note.checked }]
          : []),
        ...(twin ? [{ kind: 'twin' as const, note: id, about: twin.id }] : []),
        ...(gone ? [{ kind: 'evidence-gone' as const, note: id, about: file }] : []),
        ...this.changed(`note:${id}`, root).map((about) => ({
          kind: 'evidence-changed' as const,
          note: id,
          about
        }))
      ]
    })
    return [...broken, ...each]
  }

  close(): void {
    this.index.close()
  }
}

/** Whether two one-liners say nearly the same: most of the words of both are shared. */
function sameWords(a: string, b: string): boolean {
  const one = new Set(questionWords(a))
  const two = new Set(questionWords(b))
  const shared = [...one].filter((word) => two.has(word)).length
  return shared >= 3 && shared / (one.size + two.size - shared) >= 0.6
}

let shared: Brain | undefined

/** The one the app itself uses. */
export function appBrain(): Brain {
  shared ??= new Brain()
  return shared
}
