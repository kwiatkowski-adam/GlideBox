// A file browser is saved as a terminal tab whose shell has this name, though no program runs in it. Saving,
// restoring, splitting and dragging it are therefore the terminal's own.

const SHELL = 'glidebox-files'

/** What a file browser tab saves as its shell; `path` is the folder, or the file to highlight. */
export const fileBrowserShell = (path?: string): string => (path ? `${SHELL}:${path}` : SHELL)

export const isFileBrowserShell = (shell: string | null | undefined): boolean =>
  shell === SHELL || shell?.startsWith(`${SHELL}:`) === true

export const fileBrowserStartPath = (shell: string): string | null =>
  shell.slice(SHELL.length + 1) || null

export type FileEntry = {
  name: string
  path: string
  directory: boolean
  /** A symbolic link; `directory` says what it leads to. */
  link: boolean
  size: number
  /** Milliseconds since 1970. */
  changed: number
  /** For a folder: how many things are in it, when that could be counted. */
  items?: number
  /** Found by a search below the folder on screen: the folders in between. */
  below?: string
}

export type FolderListing = { folder: string; entries: FileEntry[]; error?: string }
export type FilePlace = { name: string; path: string; kind: 'home' | 'folder' | 'disk' }
export type FileThumbnail = { picture: string; seconds?: number } | { text: string }

export type FileView = 'list' | 'columns' | 'gallery'
export type FileSort = 'name' | 'changed' | 'size' | 'kind'
export type FileOrder = { sort: FileSort; reverse: boolean; foldersFirst: boolean }

export const isHidden = (name: string): boolean => name.startsWith('.')

export const parentFolder = (path: string): string => path.replace(/\/[^/]*$/, '') || '/'
export const fileName = (path: string): string => path.slice(path.lastIndexOf('/') + 1) || '/'
export const joinPath = (folder: string, name: string): string =>
  folder === '/' ? `/${name}` : `${folder}/${name}`
export const isInside = (path: string, folder: string): boolean =>
  path === folder || path.startsWith(folder === '/' ? '/' : `${folder}/`)

/** The folders between `folder` and something below it: "src/icons". */
export const foldersBetween = (path: string, folder: string): string =>
  parentFolder(path).slice(folder === '/' ? 1 : folder.length + 1)

const extension = (name: string): string => /[^.]\.([^.]+)$/.exec(name)?.[1]?.toLowerCase() ?? ''

const byName = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' }).compare
const COMPARE: Record<FileSort, (a: FileEntry, b: FileEntry) => number> = {
  name: () => 0,
  // Newest and biggest first, which is what one looks for.
  changed: (a, b) => b.changed - a.changed,
  size: (a, b) => (a.directory || b.directory ? 0 : b.size - a.size),
  kind: (a, b) => byName(extension(a.name), extension(b.name))
}

/** A name as a search sees it: without case and accents, however the disk spells them. */
export const foldName = (name: string): string =>
  name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

/** A search finds the names that hold all of its words, in any order. */
export const searchWords = (query: string): string[] => query.split(/\s+/).filter(Boolean)

/** Whether a name holds every word of a search; an empty search finds everything. */
export function nameFilter(query: string): (name: string) => boolean {
  const words = searchWords(foldName(query))
  return (name) => {
    const folded = words.length > 0 ? foldName(name) : ''
    return words.every((word) => folded.includes(word))
  }
}

/** How well a name that holds the words matches: 0 is the very name, then a start, a word's start, anywhere. */
export function nameRank(name: string, words: readonly string[]): number {
  const folded = foldName(name)
  const query = foldName(words.join(' '))
  if (folded === query || folded.replace(/(.)\.[^.]*$/, '$1') === query) {
    return 0
  }
  const at = folded.indexOf(foldName(words[0] ?? ''))
  return at === 0 ? 1 : at > 0 && !/[\p{L}\p{N}]/u.test(folded[at - 1]) ? 2 : 3
}

/** What a folder shows: filtered by the search text and hidden files, in the chosen order. */
export function arrangeEntries(
  entries: readonly FileEntry[],
  order: FileOrder & { hidden: boolean; query: string }
): FileEntry[] {
  const matches = nameFilter(order.query)
  const turn = order.reverse ? -1 : 1
  return entries
    .filter(({ name }) => (order.hidden || !isHidden(name)) && matches(name))
    .sort(
      (a, b) =>
        (order.foldersFirst ? Number(b.directory) - Number(a.directory) : 0) ||
        turn * (COMPARE[order.sort](a, b) || byName(a.name, b.name))
    )
}

export type GridKey = 'left' | 'right' | 'up' | 'down'

/** Where an arrow key leads in the gallery: folders fill their own rows first, then the files start a new one. */
export function gridStep(
  index: number,
  key: GridKey,
  grid: { columns: number; folders: number; total: number }
): number {
  const { columns, folders, total } = grid
  if (key === 'left' || key === 'right') {
    return Math.min(total - 1, Math.max(0, index + (key === 'left' ? -1 : 1)))
  }
  const folderRows = Math.ceil(folders / columns)
  const inFolders = index < folders
  const row = inFolders
    ? Math.floor(index / columns)
    : folderRows + Math.floor((index - folders) / columns)
  const column = (inFolders ? index : index - folders) % columns
  const next = row + (key === 'up' ? -1 : 1)
  if (next < 0) {
    return index
  }
  if (next < folderRows) {
    return Math.min(folders - 1, next * columns + column)
  }
  const start = folders + (next - folderRows) * columns
  return start < total ? Math.min(total - 1, start + column) : index
}

/** The paths from one entry to another, both included, as Shift selects them. */
export function pathsBetween(entries: readonly FileEntry[], from: string, to: string): string[] {
  const ends = [from, to].map((path) => entries.findIndex((entry) => entry.path === path))
  return ends.includes(-1)
    ? [to]
    : entries.slice(Math.min(...ends), Math.max(...ends) + 1).map(({ path }) => path)
}

const UNITS = ['B', 'KB', 'MB', 'GB', 'TB']

/** Counted in thousands, as macOS does. */
export function fileSize(bytes: number): string {
  const unit = Math.min(UNITS.length - 1, Math.floor(Math.log10(Math.max(1, bytes)) / 3))
  const value = bytes / 1000 ** unit
  return `${value >= 100 || unit < 2 ? Math.round(value) : value.toFixed(1)} ${UNITS[unit]}`
}

export function itemCount(items: number | undefined): string {
  return items === undefined ? '' : items === 1 ? '1 item' : `${items} items`
}

/** "Today, 16:04", "14 Dec" or "14 Dec 2024". */
export function changedLabel(changed: number, now = new Date()): string {
  const date = new Date(changed)
  const day = (offset: number): string =>
    new Date(now.getFullYear(), now.getMonth(), now.getDate() - offset).toDateString()
  const recent = [0, 1].findIndex((offset) => date.toDateString() === day(offset))
  if (recent !== -1) {
    const time = date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
    return `${recent === 0 ? 'Today' : 'Yesterday'}, ${time}`
  }
  return date.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    ...(date.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' })
  })
}

const KINDS: Record<string, string> = {
  md: 'Markdown',
  txt: 'Text',
  json: 'JSON',
  ts: 'TypeScript',
  tsx: 'TypeScript',
  js: 'JavaScript',
  jsx: 'JavaScript',
  py: 'Python',
  sh: 'Shell script',
  html: 'HTML',
  css: 'CSS',
  ...Object.fromEntries(['mov', 'mp4', 'm4v', 'webm', 'mkv', 'avi'].map((end) => [end, 'Video']))
}

export function kindLabel(entry: Pick<FileEntry, 'name' | 'directory' | 'link'>): string {
  const end = extension(entry.name)
  const kind = entry.directory
    ? 'Folder'
    : (KINDS[end] ?? (end ? `${end.toUpperCase()} file` : 'File'))
  return entry.link ? `Link to ${kind.toLowerCase()}` : kind
}

/** Why a name cannot be used, or null when it can. */
export function nameProblem(name: string): string | null {
  return name.trim() === ''
    ? 'A name is needed.'
    : /[/\0]/.test(name) || name === '.' || name === '..'
      ? `"${name}" cannot be used as a name.`
      : null
}

/** A folder and the ones above it, outermost first, for the clickable path. The home folder is one step. */
export function pathSteps(folder: string, home = ''): { name: string; path: string }[] {
  const atHome = home !== '' && isInside(folder, home)
  const base = atHome ? home : ''
  const names = folder.slice(base.length).split('/').filter(Boolean)
  return [
    atHome ? { name: 'Home', path: home } : { name: '/', path: '/' },
    ...names.map((name, i) => ({ name, path: `${base}/${names.slice(0, i + 1).join('/')}` }))
  ]
}

/** Paths as text for an agent's prompt; quoted where a space would cut them short. */
export const pathsForPrompt = (paths: readonly string[]): string =>
  paths.map((path) => (/\s/.test(path) ? JSON.stringify(path) : path)).join(' ')

/** Pinned folders are one setting, separated as in PATH: macOS does not allow a colon in a name. */
export const readPins = (setting: string): string[] => setting.split(':').filter(Boolean)
export const writePins = (pins: readonly string[]): string | null => pins.join(':') || null
