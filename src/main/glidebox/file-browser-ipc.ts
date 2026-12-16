import { ipcMain, shell } from 'electron'
import { homedir } from 'node:os'
import { isAbsolute } from 'node:path'
import type { FolderListing } from '../../shared/glidebox/file-browser'
import {
  createEntry,
  findFolder,
  listingMark,
  listPlaces,
  readFolder,
  renameEntry,
  transferEntries
} from './file-browser-folders'

/** A path from the window; the file system would read a relative one from GlideBox's own folder. */
function full(path: unknown): string {
  if (typeof path !== 'string' || !isAbsolute(path)) {
    throw new Error('A full path is needed.')
  }
  return path
}
const fullPaths = (paths: unknown): string[] => (Array.isArray(paths) ? paths : []).map(full)

export function registerFileBrowser(): void {
  /** Null when nothing changed since the listing with this mark, so asking again costs nothing. */
  const list = async (
    _event: unknown,
    folder: unknown,
    seen: unknown
  ): Promise<{ mark: string; listing: FolderListing } | null> => {
    const listing = await readFolder(full(folder))
    const mark = listingMark(listing)
    return mark === seen ? null : { mark, listing }
  }
  ipcMain.handle('glidebox:files:list', list)
  ipcMain.handle('glidebox:files:find', (_event, path: unknown) =>
    findFolder(full(path === '~' ? homedir() : path))
  )
  ipcMain.handle('glidebox:files:places', () => listPlaces())
  ipcMain.handle('glidebox:files:create', (_event, folder, name, directory) =>
    createEntry(full(folder), String(name), directory === true)
  )
  ipcMain.handle('glidebox:files:rename', (_event, path, name) =>
    renameEntry(full(path), String(name))
  )
  ipcMain.handle('glidebox:files:transfer', (_event, paths, folder, move) =>
    transferEntries(fullPaths(paths), full(folder), move === true)
  )
  ipcMain.handle('glidebox:files:trash', async (_event, paths) => {
    for (const path of fullPaths(paths)) {
      await shell.trashItem(path)
    }
  })
}
