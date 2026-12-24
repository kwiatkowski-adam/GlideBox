import { ipcRenderer } from 'electron'
import { subscribeToIpc } from '../subscribe-to-ipc'
import type {
  FileEntry,
  FilePlace,
  FileThumbnail,
  FolderListing
} from '../../../shared/glidebox/file-browser'
import type {
  DiffFile,
  DiffRequest,
  GitAction,
  Hub,
  RepoDetails,
  RepoSummary
} from '../../../shared/glidebox/git-tab'
import type {
  BrainChange,
  BrainGraph,
  BrainItem,
  BrainNote,
  BrainNoteDraft,
  BrainOverview,
  BrainPage,
  BrainProblem,
  BrainStats,
  BrainToolServers,
  BrainUse
} from '../../../shared/glidebox/brain/brain-types'
import type { GlideboxSnapshot } from '../../../shared/glidebox/glidebox-config'

const files = {
  /** A folder's content; null when it is still what the listing with this mark said. */
  list: (folder: string, seen?: string): Promise<{ mark: string; listing: FolderListing } | null> =>
    ipcRenderer.invoke('glidebox:files:list', folder, seen),
  /** The folder to show for a path, and the file in it. `~` is the home folder. */
  find: (path: string): Promise<{ folder: string; file?: string }> =>
    ipcRenderer.invoke('glidebox:files:find', path),
  /** Names below a folder, best first. Null when the tab has searched again since; an empty query only stops. */
  search: (
    tabId: string,
    folder: string,
    query: string,
    pass: 'quick' | 'full',
    hidden: boolean
  ): Promise<FileEntry[] | null> =>
    ipcRenderer.invoke('glidebox:files:search', tabId, folder, query, pass, hidden),
  places: (): Promise<FilePlace[]> => ipcRenderer.invoke('glidebox:files:places'),
  thumbnail: (path: string): Promise<FileThumbnail | null> =>
    ipcRenderer.invoke('glidebox:files:thumbnail', path),
  create: (folder: string, name: string, directory: boolean): Promise<string> =>
    ipcRenderer.invoke('glidebox:files:create', folder, name, directory),
  rename: (path: string, name: string): Promise<string> =>
    ipcRenderer.invoke('glidebox:files:rename', path, name),
  /** Copies or moves into a folder; answers with the new paths. */
  transfer: (paths: readonly string[], folder: string, move: boolean): Promise<string[]> =>
    ipcRenderer.invoke('glidebox:files:transfer', paths, folder, move),
  trash: (paths: readonly string[]): Promise<void> =>
    ipcRenderer.invoke('glidebox:files:trash', paths)
}

const git = {
  /** The repos among these projects, and in these folders. */
  repos: (projects: readonly string[], folders: readonly string[]): Promise<RepoSummary[]> =>
    ipcRenderer.invoke('glidebox:git:repos', projects, folders),
  /** Everything on GitHub, at most a minute old; `now` asks again at once. */
  hub: (now: boolean): Promise<Hub> => ipcRenderer.invoke('glidebox:git:hub', now),
  details: (repo: string): Promise<RepoDetails> => ipcRenderer.invoke('glidebox:git:details', repo),
  diff: (repo: string, request: DiffRequest): Promise<DiffFile[]> =>
    ipcRenderer.invoke('glidebox:git:diff', repo, request),
  act: (repo: string, action: GitAction): Promise<void> =>
    ipcRenderer.invoke('glidebox:git:act', repo, action),
  /** Copies a GitHub repo into a folder and answers with the new one. */
  clone: (slug: string, parent: string): Promise<string> =>
    ipcRenderer.invoke('glidebox:git:clone', slug, parent)
}

/** `cwd` is the folder of the workspace the Brain is shown for: it decides which project and docs are seen. */
const brain = {
  overview: (cwd: string): Promise<BrainOverview> =>
    ipcRenderer.invoke('glidebox:brain:overview', cwd),
  /** Everything an agent in this folder can open. */
  items: (cwd: string): Promise<BrainItem[]> => ipcRenderer.invoke('glidebox:brain:items', cwd),
  /** The same ranking agents get, up to 40: skills, notes and memories first, then parts of docs. */
  search: (cwd: string, query: string): Promise<BrainItem[]> =>
    ipcRenderer.invoke('glidebox:brain:search', cwd, query),
  read: (cwd: string, ref: string): Promise<BrainPage> =>
    ipcRenderer.invoke('glidebox:brain:read', cwd, ref),
  /** Null when it is gone or its header can't be read. */
  note: (id: string): Promise<BrainNote | null> => ipcRenderer.invoke('glidebox:brain:note', id),
  /** A new note, or with `update` the next version of that one. */
  save: (cwd: string, draft: BrainNoteDraft, update?: string): Promise<BrainNote> =>
    ipcRenderer.invoke('glidebox:brain:save', cwd, draft, update),
  remove: (id: string): Promise<void> => ipcRenderer.invoke('glidebox:brain:remove', id),
  /** Says the note still holds today. */
  confirm: (id: string, cwd?: string): Promise<void> =>
    ipcRenderer.invoke('glidebox:brain:confirm', id, cwd),
  /** Notes with something for a person to decide, of every project. */
  waiting: (): Promise<BrainNote[]> => ipcRenderer.invoke('glidebox:brain:waiting'),
  /** `accept`: agents of its project may read it. `share`: of every project. Null when it was dropped. */
  decide: (id: string, decision: 'accept' | 'share' | 'decline'): Promise<BrainNote | null> =>
    ipcRenderer.invoke('glidebox:brain:decide', id, decision),
  /** The latest changes, newest first; of one note when named. */
  history: (id?: string): Promise<BrainChange[]> =>
    ipcRenderer.invoke('glidebox:brain:history', id),
  /** Fails with a sentence for the person when a newer change would be lost. */
  undo: (change: string): Promise<BrainChange> => ipcRenderer.invoke('glidebox:brain:undo', change),
  check: (cwd: string): Promise<BrainProblem[]> => ipcRenderer.invoke('glidebox:brain:check', cwd),
  graph: (cwd: string): Promise<BrainGraph> => ipcRenderer.invoke('glidebox:brain:graph', cwd),
  /** What agents got, newest first; of one session when named. */
  uses: (session?: string): Promise<BrainUse[]> =>
    ipcRenderer.invoke('glidebox:brain:uses', session),
  /** All uses on record added up, by day and by entry. */
  stats: (cwd: string): Promise<BrainStats> => ipcRenderer.invoke('glidebox:brain:stats', cwd),
  /** What sessions in this project said of their work, newest first, also those that wait for a person. */
  records: (cwd: string): Promise<BrainNote[]> => ipcRenderer.invoke('glidebox:brain:records', cwd),
  /** The newest record of one session that agents may read; null when there is none. */
  sessionRecord: (session: string): Promise<BrainNote | null> =>
    ipcRenderer.invoke('glidebox:brain:sessionRecord', session),
  acceptRecord: (cwd: string, id: string): Promise<void> =>
    ipcRenderer.invoke('glidebox:brain:acceptRecord', cwd, id),
  /** For good: there is no undo. */
  removeRecord: (cwd: string, id: string): Promise<void> =>
    ipcRenderer.invoke('glidebox:brain:removeRecord', cwd, id),
  /** Claude Code's tool servers nobody uses in this project, and those left out of it. */
  servers: (cwd: string): Promise<BrainToolServers> =>
    ipcRenderer.invoke('glidebox:brain:servers', cwd),
  chooseServers: (
    cwd: string,
    names: readonly string[],
    choice: 'leave-out' | 'keep'
  ): Promise<void> => ipcRenderer.invoke('glidebox:brain:chooseServers', cwd, names, choice),
  /** Shows a note, or the Brain's folder, in the system's file manager. */
  reveal: (id?: string): Promise<void> => ipcRenderer.invoke('glidebox:brain:reveal', id),
  /** Notes, reviews or uses changed, in this window or anywhere else. */
  onChanged: (callback: () => void): (() => void) =>
    subscribeToIpc('glidebox:brain:changed', () => callback())
}

export const glideboxApi = {
  files,
  git,
  brain,
  get: (): Promise<GlideboxSnapshot> => ipcRenderer.invoke('glidebox:get'),
  patch: (changes: Record<string, unknown>): Promise<GlideboxSnapshot> =>
    ipcRenderer.invoke('glidebox:patch', changes),
  /** A picture of a file the app has no viewer for, as a data URL; null when macOS has none. */
  quickLook: (path: string): Promise<string | null> =>
    ipcRenderer.invoke('glidebox:quickLook', path),
  reveal: (): Promise<void> => ipcRenderer.invoke('glidebox:reveal'),
  onChanged: (callback: (snapshot: GlideboxSnapshot) => void): (() => void) =>
    subscribeToIpc('glidebox:changed', (_event, snapshot: GlideboxSnapshot) => callback(snapshot))
}

export type GlideboxApi = typeof glideboxApi
