import { ipcRenderer } from 'electron'
import { subscribeToIpc } from '../subscribe-to-ipc'
import type {
  FileEntry,
  FilePlace,
  FileThumbnail,
  FolderListing
} from '../../../shared/glidebox/file-browser'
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

export const glideboxApi = {
  files,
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
