import { useEffect } from 'react'
import { create } from 'zustand'
import {
  arrangeEntries,
  fileName,
  foldersBetween,
  nameFilter,
  type FileEntry,
  type FileOrder,
  type FolderListing
} from '../../../../shared/glidebox/file-browser'
import { useGlideboxSetting } from '../glidebox-store'
import {
  entriesOf,
  fileBrowser,
  highlighted,
  listingOf,
  orderNow,
  type FileBrowserState
} from './file-browser-state'

// What a tab lists: its folder, and while searching also what the main process found in the folders below.

type Found = { folder: string; query: string; entries: FileEntry[]; busy: boolean }
const useFound = create<Record<string, Found>>(() => ({}))

const TYPING_MS = 80
/** One letter is in nearly every name. */
const MIN_LETTERS = 2
/** With fewer the index takes longer to find starts of words than anything else. */
const QUICK_LETTERS = 3

const joined = new WeakMap<
  readonly FileEntry[],
  { own: readonly FileEntry[]; key: string; entries: FileEntry[] }
>()

/** The folder's own matches, which are there at once, and after them what was found further below. */
function withFound(
  own: FileEntry[],
  found: Found | undefined,
  state: Pick<FileBrowserState, 'folder' | 'query'>,
  order: FileOrder & { hidden: boolean }
): FileEntry[] {
  if (found?.folder !== state.folder || state.query.trim().length < MIN_LETTERS) {
    return own
  }
  const key = JSON.stringify({ ...order, query: state.query })
  const known = joined.get(found.entries)
  if (known?.own === own && known.key === key) {
    return known.entries
  }
  // What the last search found stays, as far as it still matches, until this one has answered.
  const matches = nameFilter(state.query)
  // Sorted by name means by how well the name matches; any other order is the one the user asked for.
  const below =
    order.sort === 'name' && !order.reverse
      ? found.entries.filter(({ name }) => matches(name))
      : arrangeEntries(found.entries, { ...order, query: state.query })
  const entries = [...own, ...below]
  joined.set(found.entries, { own, key, entries })
  return entries
}

/** Everything a tab lists now. `searching` is true while more may still turn up. */
export function useShownEntries(
  tabId: string,
  state: FileBrowserState,
  listing: FolderListing | undefined,
  order: FileOrder & { hidden: boolean }
): { entries: FileEntry[]; searching: boolean } {
  const { folder, query } = state
  const { hidden } = order
  const found = useFound((all) => all[tabId])
  const on = useGlideboxSetting<boolean>('files.searchBelow') && query.trim().length >= MIN_LETTERS
  useEffect(() => {
    const files = window.api.glidebox?.files
    if (!on || !files) {
      useFound.setState((all) => {
        const { [tabId]: _gone, ...others } = all
        return others
      }, true)
      return
    }
    let current = true
    const show = (entries: FileEntry[] | null, busy: boolean): void => {
      if (current && entries) {
        useFound.setState({ [tabId]: { folder, query, entries, busy } })
      }
    }
    const timer = setTimeout(() => {
      let complete = false
      if (query.split(/\s+/).some((word) => word.length >= QUICK_LETTERS)) {
        void files.search(tabId, folder, query, 'quick', hidden).then(
          (entries) => complete || show(entries, true),
          () => {}
        )
      }
      void files
        .search(tabId, folder, query, 'full', hidden)
        .catch(() => [])
        .then((entries) => {
          complete = true
          show(entries, false)
          // Ends the quick pass; a short word can take it longer than the full one.
          return current ? files.search(tabId, folder, '', 'quick', hidden) : null
        })
        .catch(() => {})
    }, TYPING_MS)
    return () => {
      current = false
      clearTimeout(timer)
      void files.search(tabId, folder, '', 'quick', hidden)
      void files.search(tabId, folder, '', 'full', hidden)
    }
  }, [tabId, folder, query, hidden, on])
  const answered = found?.folder === folder && found.query === query && !found.busy
  return {
    entries: withFound(entriesOf(listing, order, query), found, state, order),
    searching: on && !answered
  }
}

/** Keeps what was found true after a change here; the index only notices a moment later. */
export function updateFound(change: (path: string) => string | null): void {
  useFound.setState((all) =>
    Object.fromEntries(
      Object.entries(all).map(([tabId, found]) => [
        tabId,
        {
          ...found,
          entries: found.entries.flatMap((entry) => {
            const path = change(entry.path)
            return path === null
              ? []
              : path === entry.path
                ? [entry]
                : [
                    {
                      ...entry,
                      path,
                      name: fileName(path),
                      below: foldersBetween(path, found.folder)
                    }
                  ]
          })
        }
      ])
    )
  )
}

/** What the keys move through, as it is on screen now. */
export function shownEntries(tabId: string): FileEntry[] {
  const state = fileBrowser(tabId)
  if (!state) {
    return []
  }
  const order = orderNow(state)
  const own = entriesOf(listingOf(state.folder), order, state.query)
  return withFound(own, useFound.getState()[tabId], state, order)
}

/** What an action is about: the marked files, or else the highlighted one. */
export function targets(tabId: string): FileEntry[] {
  const state = fileBrowser(tabId)
  const entries = shownEntries(tabId)
  const names = new Set(state?.marked)
  const marked = entries.filter(({ path }) => names.has(path))
  const one = highlighted(entries, state?.cursor)
  return marked.length > 0 ? marked : one ? [one] : []
}
