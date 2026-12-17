import { ipcMain, shell } from 'electron'
import { homedir } from 'node:os'
import { isAbsolute } from 'node:path'
import type { FileEntry, FolderListing } from '../../shared/glidebox/file-browser'
import {
  createEntry,
  findFolder,
  listingMark,
  listPlaces,
  readFolder,
  renameEntry,
  transferEntries
} from './file-browser-folders'
import { searchFiles } from './file-search'

/** A path from the window; the file system would read a relative one from GlideBox's own folder. */
function full(path: unknown): string {
  if (typeof path !== 'string' || !isAbsolute(path)) {
    throw new Error('A full path is needed.')
  }
  return path
}
/** The search each file browser waits for; its next one ends it, so fast typing never piles up. */
const searches = new Map<string, AbortController>()

async function search(
  event: { sender: { id: number } },
  tabId: unknown,
  folder: unknown,
  query: unknown,
  pass: unknown,
  hidden: unknown
): Promise<FileEntry[] | null> {
  const quick = pass === 'quick'
  const key = `${event.sender.id}:${String(tabId)}:${quick ? 'quick' : 'full'}`
  searches.get(key)?.abort()
  if (typeof query !== 'string' || query.trim() === '') {
    searches.delete(key)
    return null
  }
  const own = new AbortController()
  searches.set(key, own)
  try {
    const entries = await searchFiles(full(folder), query, {
      pass: quick ? 'quick' : 'full',
      hidden: hidden === true,
      signal: own.signal
    })
    return own.signal.aborted ? null : entries
  } finally {
    if (searches.get(key) === own) {
      searches.delete(key)
    }
  }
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
  ipcMain.handle('glidebox:files:search', search)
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
