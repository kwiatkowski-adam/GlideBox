import { toast } from 'sonner'
import {
  fileName,
  gridStep,
  parentFolder,
  pathsBetween,
  pathsForPrompt,
  readPins,
  writePins,
  type FileEntry,
  type FileView
} from '../../../../shared/glidebox/file-browser'
import { changeGlidebox } from '../glidebox-install'
import { glideboxSetting } from '../glidebox-store'
import { runFileAction, useFileMenu, type FileAction } from './file-actions'
import type { FileCommand } from './file-browser-keys'
import {
  fileBrowser,
  goTo,
  highlighted,
  orderNow,
  patchFileBrowser,
  viewOf
} from './file-browser-state'
import { shownEntries, targets } from './file-search-results'
import { openFilesInGlidebox, reportFailure } from './file-browser-tabs'
import { fileListElement, focusFileList } from './file-list-focus'
import { copyFiles, countLabel, pasteFiles, trashFiles } from './file-operations'

export type FileBrowserTab = {
  tabId: string
  worktreeId: string
  confirm: (options: { title: string; confirmLabel: string }) => Promise<boolean>
}

/** How many tiles the gallery of each tab shows side by side. */
export const gridColumns = new Map<string, number>()

const PAGE = 10

export const saveSetting = (changes: Record<string, unknown>): void =>
  void changeGlidebox(changes).catch(reportFailure)

const toggleSetting = (key: string): void => saveSetting({ [key]: !glideboxSetting<boolean>(key) })

let previewShownAs = 'auto'

export function togglePreview(): void {
  const now = glideboxSetting<string>('files.preview')
  if (now !== 'off') {
    previewShownAs = now
  }
  saveSetting({ 'files.preview': now === 'off' ? previewShownAs : 'off' })
}

export const switchView = (tabId: string, view: FileView): void =>
  patchFileBrowser(tabId, { view, full: false })

export function togglePin(path: string): void {
  const pins = readPins(glideboxSetting<string>('files.pinned'))
  const next = pins.includes(path) ? pins.filter((pin) => pin !== path) : [...pins, path]
  saveSetting({ 'files.pinned': writePins(next) })
}

/** Highlights an entry. `extend` also selects everything from the last plain one, `toggle` marks just this one. */
export function moveTo(tabId: string, path: string, how?: 'extend' | 'toggle'): void {
  const state = fileBrowser(tabId)
  if (!state) {
    return
  }
  const entries = shownEntries(tabId)
  const now = highlighted(entries, state.cursor)?.path ?? path
  if (how === 'extend') {
    const anchor = state.anchor ?? now
    patchFileBrowser(tabId, {
      cursor: path,
      anchor,
      marked: pathsBetween(entries, anchor, path)
    })
  } else if (how === 'toggle') {
    const marked = state.marked.length > 0 || state.selecting ? state.marked : [now]
    const left = marked.filter((other) => other !== path)
    patchFileBrowser(tabId, {
      cursor: path,
      anchor: path,
      marked: left.length < marked.length ? left : [...marked, path]
    })
  } else {
    patchFileBrowser(tabId, {
      cursor: path,
      anchor: null,
      marked: state.selecting ? state.marked : []
    })
  }
}

function step(tabId: string, command: FileCommand, extend: boolean): void {
  const entries = shownEntries(tabId)
  const state = fileBrowser(tabId)
  if (!state || entries.length === 0) {
    return
  }
  const index = entries.findIndex(({ path }) => path === highlighted(entries, state.cursor)?.path)
  const gallery = viewOf(state) === 'gallery'
  const columns = gallery ? (gridColumns.get(tabId) ?? 1) : 1
  const moveBy = (key: 'up' | 'down' | 'left' | 'right'): number =>
    gallery && !state.full
      ? gridStep(index, key, {
          columns,
          // Without folders first they are mixed in, and the gallery draws them as tiles.
          folders: orderNow(state).foldersFirst
            ? entries.filter(({ directory }) => directory).length
            : 0,
          total: entries.length
        })
      : index + (key === 'up' || key === 'left' ? -1 : 1)
  const next =
    command === 'first'
      ? 0
      : command === 'last'
        ? entries.length - 1
        : command === 'pageUp'
          ? index - PAGE * columns
          : command === 'pageDown'
            ? index + PAGE * columns
            : command === 'up' || command === 'down' || command === 'left' || command === 'right'
              ? moveBy(command)
              : index
  const entry = entries[Math.min(entries.length - 1, Math.max(0, next))]
  moveTo(tabId, entry.path, extend ? 'extend' : undefined)
}

export function openEntries(tab: FileBrowserTab, entries: readonly FileEntry[]): void {
  if (entries.length === 1 && entries[0].directory) {
    void goTo(tab.tabId, entries[0].path).catch(reportFailure)
    return
  }
  const files = entries.filter(({ directory }) => !directory).map(({ path }) => path)
  if (files.length > 0) {
    void openFilesInGlidebox(tab.worktreeId, files, tab.tabId)
  }
}

/** The place on screen of the highlighted row or tile, for a menu that belongs to it. */
function besideHighlight(tabId: string): { x: number; y: number } {
  const list = fileListElement(tabId)
  const row = list?.querySelector('[data-cursor]') ?? list
  const { left = 0, top = 0, width = 0, height = 0 } = row?.getBoundingClientRect() ?? {}
  return { x: left + Math.min(width / 2, 120), y: Math.min(top + height, window.innerHeight - 40) }
}

/** The file actions' own description of what is selected; an empty folder stands for itself. */
function actionTarget(tab: FileBrowserTab): Parameters<typeof runFileAction>[1] {
  const chosen = targets(tab.tabId)
  return {
    worktreeId: tab.worktreeId,
    browserTabId: tab.tabId,
    paths: chosen.length > 0 ? chosen.map(({ path }) => path) : [folderOf(tab.tabId)],
    directory: chosen.length === 0 || (chosen.length === 1 && chosen[0].directory)
  }
}

export const runOnSelection = (
  tab: FileBrowserTab,
  action: FileAction,
  at = besideHighlight(tab.tabId)
): void => runFileAction(action, actionTarget(tab), at)

const folderOf = (tabId: string): string => fileBrowser(tabId)?.folder ?? '/'

async function copyText(text: string, what: string): Promise<void> {
  await window.api.ui.writeClipboardText(text)
  toast.success(`Copied ${what}`)
}

async function trash(tab: FileBrowserTab): Promise<void> {
  const { tabId } = tab
  const paths = targets(tabId).map(({ path }) => path)
  if (paths.length === 0) {
    return
  }
  if (glideboxSetting<boolean>('files.confirmTrash')) {
    const confirmed = await tab.confirm({
      title: `Move ${countLabel(paths)} to the Trash?`,
      confirmLabel: 'Move to Trash'
    })
    // The question holds the keyboard until it has faded out, and then gives it to nobody.
    setTimeout(() => focusFileList(tabId, true), 300)
    if (!confirmed) {
      return
    }
  }
  const entries = shownEntries(tabId)
  const going = new Set(paths)
  const last = entries.findLastIndex(({ path }) => going.has(path))
  const next = entries[last + 1] ?? entries.findLast(({ path }) => !going.has(path))
  await trashFiles(tabId, paths, next?.path ?? null)
}

/** Everything the keys, the toolbar and the right-click menu can do. */
export function runFileCommand(tab: FileBrowserTab, command: FileCommand, extend = false): void {
  const { tabId } = tab
  const state = fileBrowser(tabId)
  if (!state) {
    return
  }
  const { folder } = state
  const chosen = targets(tabId)
  const paths = chosen.map(({ path }) => path)
  const patch = (changes: Parameters<typeof patchFileBrowser>[1]): void =>
    patchFileBrowser(tabId, changes)
  const go = (path: string, how?: 'back' | 'forward'): void =>
    void goTo(tabId, path, how).catch(reportFailure)

  switch (command) {
    case 'open': {
      const one = highlighted(shownEntries(tabId), state.cursor)
      if (state.selecting && one) {
        moveTo(tabId, one.path, 'toggle')
      } else {
        openEntries(tab, chosen)
      }
      return
    }
    case 'parent':
      return state.full ? patch({ full: false }) : go(parentFolder(folder))
    case 'enclosing': {
      const one = highlighted(shownEntries(tabId), state.cursor)
      return one
        ? void goTo(tabId, parentFolder(one.path))
            .then(() => patch({ cursor: one.path }))
            .catch(reportFailure)
        : undefined
    }
    case 'back':
      return state.back.length > 0 ? go(state.back.at(-1) ?? folder, 'back') : undefined
    case 'forward':
      return state.forward.length > 0 ? go(state.forward.at(-1) ?? folder, 'forward') : undefined
    case 'menu':
      return useFileMenu.setState({ menu: { ...actionTarget(tab), ...besideHighlight(tabId) } })
    case 'search':
      return document
        .querySelector<HTMLElement>(`[data-glidebox-file-search="${CSS.escape(tabId)}"]`)
        ?.focus()
    case 'preview':
      return viewOf(state) === 'gallery' ? patch({ full: !state.full }) : togglePreview()
    case 'hidden':
      return patch({ hidden: !(state.hidden ?? glideboxSetting<boolean>('files.hidden')) })
    case 'places':
      return toggleSetting('files.places')
    case 'options':
    case 'keys':
      return patch({ dialog: command })
    case 'reverse':
      return patch({ reverse: !state.reverse })
    case 'list':
    case 'columns':
    case 'gallery':
      return switchView(tabId, command)
    case 'select':
      return patch(state.selecting ? { selecting: false, marked: [] } : { selecting: true })
    case 'selectAll':
      return patch({ marked: shownEntries(tabId).map(({ path }) => path) })
    case 'cancel':
      return patch({ marked: [], selecting: false, query: '', full: false, anchor: null })
    case 'newFile':
    case 'newFolder':
      return patch({ naming: { directory: command === 'newFolder' }, full: false, marked: [] })
    case 'rename':
      return paths.length === 1 ? patch({ naming: { path: paths[0] } }) : undefined
    case 'copy':
    case 'cut':
      return paths.length > 0 ? copyFiles(paths, command === 'cut') : undefined
    case 'paste':
      return void pasteFiles(tabId, folder).catch(reportFailure)
    case 'trash':
      return void trash(tab).catch(reportFailure)
    case 'copyPath':
      return void copyText(
        pathsForPrompt(paths.length > 0 ? paths : [folder]),
        paths.length > 1 ? `${paths.length} paths` : `the path of "${fileName(paths[0] ?? folder)}"`
      ).catch(reportFailure)
    case 'copyFolderPath':
      return void copyText(folder, `the path of "${fileName(folder)}"`).catch(reportFailure)
    case 'pin':
      return togglePin(chosen.length === 1 && chosen[0].directory ? chosen[0].path : folder)
    case 'up':
    case 'down':
    case 'left':
    case 'right':
    case 'pageUp':
    case 'pageDown':
    case 'first':
    case 'last':
      return step(tabId, command, extend)
  }
}
