import { useEffect } from 'react'
import { create } from 'zustand'
import { installWindowVisibilityInterval } from '@/lib/window-activity/window-visibility-interval'
import {
  arrangeEntries,
  fileBrowserStartPath,
  isInside,
  joinPath,
  type FileEntry,
  type FileOrder,
  type FileSort,
  type FileView,
  type FolderListing
} from '../../../../shared/glidebox/file-browser'
import { glideboxSetting, useGlideboxSetting } from '../glidebox-store'

/** Kept for each tab, also after a restart. */
type Remembered = {
  folder: string
  view?: FileView
  sort?: FileSort
  reverse?: boolean
  hidden?: boolean
  cursor?: string | null
}

export type FileBrowserState = Remembered & {
  /** Files marked together; empty means the highlighted one counts. */
  marked: string[]
  /** Where a Shift selection starts. */
  anchor: string | null
  /** superfile's select mode: Enter marks instead of opening. */
  selecting: boolean
  query: string
  /** The name being typed: for an existing path, or for something new. */
  naming: { path: string } | { directory: boolean } | null
  /** Gallery: the highlighted file fills the place of the tiles. */
  full: boolean
  dialog: 'options' | 'keys' | null
  back: string[]
  forward: string[]
}

const FRESH = {
  marked: [],
  anchor: null,
  selecting: false,
  query: '',
  naming: null,
  full: false,
  dialog: null,
  back: [],
  forward: []
} satisfies Partial<FileBrowserState>

/** Every open file browser, by tab. */
export const useFileBrowsers = create<Record<string, FileBrowserState>>(() => ({}))
export const fileBrowser = (tabId: string): FileBrowserState | undefined =>
  useFileBrowsers.getState()[tabId]

const REMEMBERED = ['folder', 'view', 'sort', 'reverse', 'hidden', 'cursor'] as const
const STORAGE_KEY = 'glidebox.fileBrowsers'
const MAX_REMEMBERED = 100

function rememberedTabs(): Record<string, Remembered> {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}')
    return saved && typeof saved === 'object' ? { ...saved } : {}
  } catch {
    return {}
  }
}

function remember(tabId: string, state: FileBrowserState): void {
  const { folder, view, sort, reverse, hidden, cursor } = state
  const { [tabId]: _previous, ...others } = rememberedTabs()
  const kept = Object.entries(others).slice(1 - MAX_REMEMBERED)
  const now: Remembered = { folder, view, sort, reverse, hidden, cursor }
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...Object.fromEntries(kept), [tabId]: now }))
  } catch {
    // Only the next launch depends on this.
  }
}

export function patchFileBrowser(tabId: string, changes: Partial<FileBrowserState>): void {
  const now = fileBrowser(tabId)
  if (now) {
    const next = { ...now, ...changes }
    useFileBrowsers.setState({ [tabId]: next })
    if (REMEMBERED.some((key) => next[key] !== now[key])) {
      remember(tabId, next)
    }
  }
}

// ---- Folder contents, shared by all file browsers

type Listed = { mark: string; listing: FolderListing }
const useFolders = create<Record<string, Listed>>(() => ({}))
const MAX_FOLDERS = 200

export const listingOf = (folder: string): FolderListing | undefined =>
  useFolders.getState()[folder]?.listing

/** Reads a folder again and answers once it is on screen. */
export async function loadFolder(folder: string): Promise<void> {
  const known = useFolders.getState()[folder]
  const next = await window.api.glidebox?.files.list(folder, known?.mark)
  if (next) {
    // ponytail: forgets everything at once; the folders on screen are read again within a second.
    const full = Object.keys(useFolders.getState()).length > MAX_FOLDERS
    useFolders.setState((all) => ({ ...(full ? {} : all), [folder]: next }), true)
  }
}

const REFRESH_MS = 1200
const BIG_REFRESH_MS = 6000
const BIG = 2000

/** A folder's content, kept current while it is shown. */
export function useFolder(folder: string | null, shown: boolean): FolderListing | undefined {
  const listing = useFolders((state) => (folder === null ? undefined : state[folder]?.listing))
  const big = (listing?.entries.length ?? 0) > BIG
  useEffect(() => {
    if (folder === null || !shown) {
      return
    }
    // ponytail: asking again beats a watcher here. An unchanged folder answers nothing, network disks work
    // too, and closing a folder watch can block the main process for seconds on macOS.
    return installWindowVisibilityInterval({
      run: () => void loadFolder(folder).catch(() => {}),
      intervalMs: big ? BIG_REFRESH_MS : REFRESH_MS
    })
  }, [folder, shown, big])
  return listing
}

// ---- What a tab shows

const NO_ENTRIES: FileEntry[] = []

type Shown = FileOrder & { hidden: boolean; query: string }

const arranged = new WeakMap<readonly FileEntry[], { key: string; entries: FileEntry[] }>()

/** The same array for the same question, so moving the highlight does not sort the folder again. */
function arrange(entries: readonly FileEntry[], shown: Shown): FileEntry[] {
  const key = JSON.stringify(shown)
  const known = arranged.get(entries)
  if (known?.key === key) {
    return known.entries
  }
  const next = { key, entries: arrangeEntries(entries, shown) }
  arranged.set(entries, next)
  return next.entries
}

export function useOrder(state: FileBrowserState | undefined): FileOrder & { hidden: boolean } {
  const sort = useGlideboxSetting<FileSort>('files.sort')
  const searching = state !== undefined && state.query.trim() !== ''
  const foldersFirst = useGlideboxSetting<boolean>('files.foldersFirst')
  const hidden = useGlideboxSetting<boolean>('files.hidden')
  return {
    sort: state?.sort ?? sort,
    reverse: state?.reverse ?? false,
    // The best match comes first then, whatever it is.
    foldersFirst: foldersFirst && !searching,
    hidden: state?.hidden ?? hidden
  }
}

export const orderNow = (state: FileBrowserState): FileOrder & { hidden: boolean } => ({
  sort: state.sort ?? glideboxSetting<FileSort>('files.sort'),
  reverse: state.reverse ?? false,
  foldersFirst: glideboxSetting<boolean>('files.foldersFirst') && state.query.trim() === '',
  hidden: state.hidden ?? glideboxSetting<boolean>('files.hidden')
})

export const viewOf = (state: FileBrowserState | undefined): FileView =>
  state?.view ?? glideboxSetting<FileView>('files.view')

/** A folder's visible entries in the tab's order; the search text only concerns its own folder. */
export function entriesOf(
  listing: FolderListing | undefined,
  order: FileOrder & { hidden: boolean },
  query: string
): FileEntry[] {
  return listing ? arrange(listing.entries, { ...order, query }) : NO_ENTRIES
}

/** The highlighted entry; the first one when the remembered one is gone. */
export const highlighted = (
  entries: readonly FileEntry[],
  cursor: string | null | undefined
): FileEntry | undefined => entries.find(({ path }) => path === cursor) ?? entries[0]

// ---- Going places

/** Where the highlight was in each folder, so coming back lands on the same file. */
const lastCursor = new Map<string, string>()

/** The newest trip of each tab: a slow folder must not pull the user back after they went elsewhere. */
const trips = new Map<string, symbol>()

/** Shows a folder, or a file's folder with the file highlighted. */
export async function goTo(
  tabId: string,
  path: string,
  step: 'new' | 'back' | 'forward' = 'new'
): Promise<void> {
  const trip = Symbol(path)
  trips.set(tabId, trip)
  const found = await window.api.glidebox?.files.find(path)
  if (!found || trips.get(tabId) !== trip) {
    return
  }
  // Read before it is shown, so a folder appears complete instead of flashing empty.
  await loadFolder(found.folder)
  const now = fileBrowser(tabId)
  if (!now || trips.get(tabId) !== trip) {
    return
  }
  const from = now.folder
  if (now.cursor) {
    lastCursor.set(from, now.cursor)
  }
  const cameOutOf =
    from !== found.folder && isInside(from, found.folder)
      ? joinPath(
          found.folder,
          from.slice(found.folder === '/' ? 1 : found.folder.length + 1).split('/')[0]
        )
      : undefined
  const cursor = found.file ?? cameOutOf ?? lastCursor.get(found.folder) ?? null
  if (from === found.folder) {
    patchFileBrowser(tabId, { cursor: found.file ?? now.cursor, marked: [], query: '' })
    return
  }
  patchFileBrowser(tabId, {
    folder: found.folder,
    cursor,
    anchor: null,
    marked: [],
    query: '',
    naming: null,
    full: false,
    ...(step === 'new'
      ? { back: [...now.back, from].slice(-50), forward: [] }
      : step === 'back'
        ? { back: now.back.slice(0, -1), forward: [...now.forward, from] }
        : { back: [...now.back, from], forward: now.forward.slice(0, -1) })
  })
}

const starting = new Set<string>()

/** Brings a tab back as it was left, or starts it at its path. */
export async function startFileBrowser(
  tabId: string,
  shell: string,
  workspace: string
): Promise<void> {
  if (fileBrowser(tabId) || starting.has(tabId)) {
    return
  }
  starting.add(tabId)
  try {
    const saved = rememberedTabs()[tabId]
    const path = saved?.folder ?? fileBrowserStartPath(shell) ?? (workspace || '~')
    const found = await window.api.glidebox?.files.find(path)
    if (found) {
      await loadFolder(found.folder)
      const cursor = found.file ?? saved?.cursor ?? null
      useFileBrowsers.setState({
        [tabId]: { ...FRESH, ...saved, folder: found.folder, cursor }
      })
    }
  } finally {
    starting.delete(tabId)
  }
}
