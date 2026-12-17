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

export const glideboxApi = {
  files,
  git,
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
