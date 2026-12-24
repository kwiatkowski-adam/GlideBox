// What the Brain holds and answers; the engine, the CLI, the agents' tools and the Brain tab share these.

export const BRAIN_NOTE_KINDS = ['fact', 'how-to', 'decision', 'pitfall'] as const
export type BrainNoteKind = (typeof BRAIN_NOTE_KINDS)[number]

export type BrainNote = {
  /** `global/<slug>` or `<project>/<slug>`: also where its file is. */
  id: string
  title: string
  /** One line that says when the note matters; what search and lists show. */
  description: string
  kind: BrainNoteKind
  /** A note in review reaches no agent until a person accepts it. */
  status: 'active' | 'review'
  /** An agent proposes this project note for every project; a person decides. */
  forEveryone: boolean
  /** Written in a turn that read the web or another outside source. */
  outside: boolean
  /** Who wrote it: an agent's name, or `you`. */
  by: string
  session: string | null
  /** What proves it: a file, a command, a commit. */
  evidence: string | null
  created: string
  /** When someone last confirmed it still holds. */
  checked: string
  body: string
  /** Header lines the Brain doesn't know, kept as they are. */
  extra: Record<string, unknown>
}

export type BrainNoteDraft = Pick<BrainNote, 'title' | 'description' | 'kind' | 'body'> &
  Partial<Pick<BrainNote, 'forEveryone' | 'outside' | 'by' | 'session' | 'evidence'>>

/** A record is what a session said of its work when its history was shortened. */
export type BrainItemKind = 'skill' | 'note' | 'memory' | 'doc' | 'record'

/** One thing an agent can open, without its text. */
export type BrainItem = {
  /** What `read` takes: `skill:<name>`, `note:<id>`, `memory:<file>`, `doc:<path>#<heading>` or `record:<id>`. */
  ref: string
  kind: BrainItemKind
  title: string
  line: string
  /** About how much of an agent's context reading it takes. */
  tokens: number
  path: string
  /** Files it rests on that hold something else since it was written or checked. */
  changed?: string[]
}

export type BrainPage = BrainItem & { text: string; folder: string }

export type BrainProject = { id: string; name: string; root: string; notes: number }

/** One change to one note file; `before` or `after` is null when the file did not exist. */
export type BrainChange = {
  id: string
  at: string
  by: string
  action: 'save' | 'edit' | 'accept' | 'decline' | 'share' | 'delete' | 'confirm' | 'undo'
  /** The files it touched, each with its text on both sides. */
  files: { note: string; before: string | null; after: string | null }[]
}

export type BrainUse = {
  at: string
  session: string | null
  agent: string
  project: string
  /** `stuck`: it was pointed to something after the same error twice. */
  action: 'search' | 'read' | 'save' | 'hint' | 'stuck'
  /** What was searched for; a hint never records the prompt, nor `stuck` the error. */
  query?: string
  refs: string[]
  /** Size of the text the agent got. */
  tokens: number
}

/** Every use the Brain still has on record, added up. */
export type BrainStats = {
  /** One row for each day, project, agent and action; `day` is `YYYY-MM-DD` in local time. */
  days: {
    day: string
    project: string
    agent: string
    action: BrainUse['action']
    count: number
    tokens: number
  }[]
  /** What agents in this project opened, or saw in results and hints. */
  entries: { ref: string; opened: number; shown: number; last: string }[]
}

export type BrainProblem = {
  kind: 'broken-link' | 'old' | 'twin' | 'evidence-gone' | 'evidence-changed' | 'unreadable'
  note: string
  /** What it is about: the missing link, the other note, the file. */
  about: string
}

/** A tool server of Claude Code that sessions in a project load. */
export type BrainToolServer = {
  name: string
  /** Sessions on record that loaded it. */
  sessions: number
  /** About how much of a session's start its names and instructions take. */
  tokens: number
}

export type BrainToolServers = {
  /** Never used here, and nobody has decided about them yet. */
  unused: BrainToolServer[]
  /** New sessions in this project start without these. */
  leftOut: string[]
}

export type BrainGraph = {
  nodes: { ref: string; kind: BrainItemKind; title: string; project: string | null }[]
  links: { from: string; to: string }[]
}

export type BrainOverview = {
  on: boolean
  home: string
  items: Record<BrainItemKind, number>
  review: number
  projects: BrainProject[]
}
