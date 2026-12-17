import { flushSync } from 'react-dom'
import { toast } from 'sonner'
import { create } from 'zustand'
import {
  fileName,
  isInside,
  parentFolder,
  pathsForPrompt
} from '../../../../shared/glidebox/file-browser'
import { extractIpcErrorMessage } from '@/runtime/errors/ipc-error'
import { fileBrowser, loadFolder, patchFileBrowser } from './file-browser-state'
import { updateFound } from './file-search-results'
import { focusFileList } from './file-list-focus'

/** Files copied or cut, for every file browser in this window. */
export const useFileClipboard = create<{ paths: readonly string[]; cut: boolean }>(() => ({
  paths: [],
  cut: false
}))

export const countLabel = (paths: readonly string[]): string =>
  paths.length === 1 ? `"${fileName(paths[0])}"` : `${paths.length} items`

/** Runs a change, says why when it fails, and reads the folders it touched again. */
async function change<T>(
  folders: readonly string[],
  work: () => Promise<T> | undefined
): Promise<T | undefined> {
  try {
    return await work()
  } catch (error) {
    toast.error(extractIpcErrorMessage(error, 'That did not work.'))
    return undefined
  } finally {
    await Promise.all([...new Set(folders)].map((folder) => loadFolder(folder).catch(() => {})))
  }
}

const without =
  (gone: readonly string[]) =>
  (path: string): string | null =>
    gone.some((one) => isInside(path, one)) ? null : path

const highlight = (tabId: string, paths: readonly string[]): void =>
  patchFileBrowser(tabId, { cursor: paths[0], marked: paths.length > 1 ? [...paths] : [] })

const systemFiles = (): Promise<readonly string[]> =>
  window.api.ui.readClipboardPasteContent().then(
    ({ filePaths }) => filePaths,
    () => []
  )

/** The files on macOS's clipboard right after the last copy here; any others came later, from another app. */
let afterCopy: Promise<readonly string[]> = Promise.resolve([])

export function copyFiles(paths: readonly string[], cut: boolean): void {
  useFileClipboard.setState({ paths, cut })
  // macOS gets one copied file as a file, and several as their paths, so both can be pasted anywhere.
  const written: Promise<unknown> =
    !cut && paths.length === 1
      ? window.api.ui.writeClipboardFile(paths[0])
      : window.api.ui.writeClipboardText(pathsForPrompt(paths))
  afterCopy = written.then(systemFiles, systemFiles)
}

export async function moveFiles(
  tabId: string,
  paths: readonly string[],
  folder: string,
  move: boolean
): Promise<boolean> {
  const made = await change([folder, ...(move ? paths.map(parentFolder) : [])], () =>
    window.api.glidebox?.files.transfer(paths, folder, move)
  )
  if (made && move) {
    updateFound(without(paths))
  }
  if (made?.length && fileBrowser(tabId)?.folder === folder) {
    highlight(tabId, made)
  } else if (made?.length) {
    patchFileBrowser(tabId, { marked: [] })
    toast.success(`${move ? 'Moved' : 'Copied'} ${countLabel(made)} to "${fileName(folder)}"`)
  }
  return made !== undefined
}

export async function pasteFiles(tabId: string, folder: string): Promise<void> {
  const own = useFileClipboard.getState()
  // Wait for a copy still on its way, or a quick paste takes whatever was on the clipboard before it.
  const known = new Set([...own.paths, ...(await afterCopy)])
  const others = (await systemFiles()).filter((path) => !known.has(path))
  const paths = others.length > 0 ? others : own.paths
  const cut = others.length === 0 && own.cut
  if (paths.length > 0 && (await moveFiles(tabId, paths, folder, cut)) && cut) {
    useFileClipboard.setState({ paths: [], cut: false })
  }
}

export async function trashFiles(
  tabId: string,
  paths: readonly string[],
  next: string | null
): Promise<void> {
  const done = await change(paths.map(parentFolder), async () => {
    await window.api.glidebox?.files.trash(paths)
    return true
  })
  if (done) {
    updateFound(without(paths))
    patchFileBrowser(tabId, { cursor: next, marked: [], selecting: false })
    toast.success(`Moved ${countLabel(paths)} to the Trash`)
  }
}

/** Finishes typing a name: a new file or folder, or another name for an existing one. */
export async function finishNaming(tabId: string, name: string): Promise<void> {
  const state = fileBrowser(tabId)
  const naming = state?.naming
  if (!state || !naming) {
    return
  }
  // Removes the field at once, so no key is lost before the keyboard is back in the list.
  flushSync(() => patchFileBrowser(tabId, { naming: null }))
  focusFileList(tabId, true)
  if (name.trim() === '') {
    return
  }
  const files = window.api.glidebox?.files
  // As in superfile, a new name that ends with a slash is a folder.
  const directory = 'directory' in naming && (naming.directory || name.endsWith('/'))
  const path = await change(['path' in naming ? parentFolder(naming.path) : state.folder], () =>
    'path' in naming
      ? files?.rename(naming.path, name)
      : files?.create(state.folder, name.replace(/\/$/, ''), directory)
  )
  if (path) {
    if ('path' in naming) {
      updateFound((other) =>
        isInside(other, naming.path) ? path + other.slice(naming.path.length) : other
      )
    }
    highlight(tabId, [path])
  }
}
