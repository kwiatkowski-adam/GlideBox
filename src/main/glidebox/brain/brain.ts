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
import { BrainIndex, type BrainHit } from './brain-index'
import { BrainNotes } from './brain-notes'
import { brainPlace, type BrainPlace } from './brain-place'
import { findBrainSources, type BrainScope } from './brain-sources'
import { docSections, hintScore, questionWords, roughTokens } from './brain-words'

export const brainHome = (): string => join(homedir(), '.glidebox', 'brain')

const FRESH_MS = 5_000
const OLD_NOTE_MS = 90 * 24 * 60 * 60_000
const MAX_HINTS = 3

export class Brain {
  readonly notes: BrainNotes
  private readonly index: BrainIndex
  private readonly updates = new Map<string, { at: number; done: Promise<void> }>()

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

  /** The best skills, notes and memories, and the best parts of documents. */
  async search(cwd: string, question: string, limit = 8): Promise<BrainHit[]> {
    await this.refresh(cwd)
    const { scopes } = this.place(cwd)
    const cards = this.index.search('cards', question, scopes)
    const docs = this.index.search('docs', question, scopes)
    const forDocs = Math.min(
      docs.length,
      Math.max(Math.floor((limit * 3) / 8), limit - cards.length)
    )
    return [...cards.slice(0, limit - forDocs), ...docs.slice(0, forDocs)]
  }

  /** What is worth saying before an agent starts on a prompt: mostly nothing. Reads the index as it is. */
  hints(cwd: string, prompt: string, skip: (item: BrainItem) => boolean = () => false): BrainHit[] {
    // A command's text is for the command.
    if (/^\s*[/!#]/.test(prompt)) {
      return []
    }
    const enough = hintScore(questionWords(prompt).length, this.index.cards())
    return this.index
      .search('cards', prompt, this.place(cwd).scopes)
      .filter((hit) => hit.score >= enough && !skip(hit))
      .slice(0, MAX_HINTS)
  }

  async read(cwd: string, ref: string): Promise<BrainPage> {
    await this.refresh(cwd)
    const { scopes } = this.place(cwd)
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
      item.kind === 'note'
        ? (this.notes.get(ref.slice('note:'.length))?.body ?? '')
        : part
          ? (docSections(file).find((section) => section.slug === part)?.text ?? file)
          : file
    return { ...found, ref, text, tokens: roughTokens(text), folder: dirname(item.path) }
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
    const nodes = [...nodeOf.values()].filter(({ ref, kind }) => kind !== 'doc' || linked.has(ref))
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
      const file = note.evidence && /^[\w@./\\-]+\.\w+$/.test(note.evidence) ? note.evidence : null
      const gone =
        file &&
        !id.startsWith('global/') &&
        !existsSync(isAbsolute(file) ? file : resolve(root, file))
      return [
        ...(Date.now() - Date.parse(note.checked) > OLD_NOTE_MS
          ? [{ kind: 'old' as const, note: id, about: note.checked }]
          : []),
        ...(twin ? [{ kind: 'twin' as const, note: id, about: twin.id }] : []),
        ...(gone ? [{ kind: 'evidence-gone' as const, note: id, about: file }] : [])
      ]
    })
    return [...broken, ...each]
  }

  close(): void {
    this.index.close()
  }
}

/** What `[[name]]` means: a ref, a note's id, its file name, a title, or a skill. */
function linkTargets(
  items: readonly (BrainItem & { scope: BrainScope })[]
): (name: string) => string | undefined {
  const names = new Map<string, string>()
  for (const { ref, title, kind } of items) {
    const file = ref.split('#')[0]
    const bare = file.slice(file.indexOf(':') + 1)
    for (const name of [
      file,
      bare,
      bare.split('/').at(-1) ?? bare,
      ...(kind === 'doc' ? [] : [title])
    ]) {
      // The first to have a name keeps it, except that notes come before everything.
      const key = name.toLowerCase().replace(/\.mdx?$/, '')
      if (!names.has(key) || (kind === 'note' && !names.get(key)?.startsWith('note:'))) {
        names.set(key, file)
      }
    }
  }
  return (name) => names.get(name.toLowerCase().replace(/\.mdx?$/, ''))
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
