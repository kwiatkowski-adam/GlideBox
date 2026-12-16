import { toast } from 'sonner'
import { create } from 'zustand'
import {
  fileBrowserShell,
  goToMessage,
  isFileBrowserShell,
  type FileBrowserEvent
} from '../../../../shared/glidebox/file-browser'
import type { TabSplitTarget } from '@/store/slices/tabs/tabs-slice-contract'
import { openAbsoluteTabEntryFile } from '@/components/tab-bar/create-entry/tab-create-entry-absolute-file'
import { focusTerminalTabSurface } from '@/components/terminal-pane/input/focus/focus-terminal-tab-surface'
import { CLIENT_LOCAL_FILE_TARGET } from '@/components/terminal-pane/host-files/terminal-host-workspace-file'
import { statUserOpenedPath } from '@/lib/files/access/user-opened-local-path'
import { workspaceFileRoot } from '@/lib/files/search/workspace-file-root'
import { sendRuntimePtyInput } from '@/runtime/hosted-terminals/input/runtime-terminal-input-send'
import { useAppStore } from '@/store/index'
import { subscribeAppStoreKeys } from '@/store/use-app-store-keys'
import { openNewTerminalTabInWorkspace } from '@/store/terminals/tabs/creation/terminal-active-workspace-creation'
import { selectKnownWorktreeById } from '@/store/workspaces/selection/known-worktree-selection'
import { glideboxSetting } from '../glidebox-store'

/** What each file browser highlights now, by tab. */
export const useFileBrowsers = create<Record<string, FileBrowserEvent>>(() => ({}))

export const isFileBrowserTab = (worktreeId: string, tabId: string): boolean =>
  isFileBrowserShell(
    useAppStore.getState().tabsByWorktree[worktreeId]?.find((tab) => tab.id === tabId)
      ?.shellOverride
  )

const report = (error: unknown): void => {
  toast.error(error instanceof Error ? error.message : String(error))
}

/** Sends a message to a tab's superfile; false while it is not running. */
export function tellFileBrowser(tabId: string, message: string): boolean {
  const ptyId = useAppStore.getState().ptyIdsByTabId[tabId]?.[0]
  return ptyId !== undefined && sendRuntimePtyInput(ptyId, message, 'driving')
}

/** Puts the keyboard in the list at once, so a key pressed right after a click or Escape is not lost. */
export function focusFileList(tabId: string): void {
  document
    .querySelector<HTMLElement>(
      `[data-terminal-tab-id="${CSS.escape(tabId)}"] .xterm-helper-textarea`
    )
    ?.focus()
}

export function goToInFileBrowser(tabId: string, path: string): void {
  tellFileBrowser(tabId, goToMessage(path))
  focusFileList(tabId)
  // Again once a tab that was hidden until now is on screen.
  focusTerminalTabSurface(tabId)
}

/** A new file browser tab at `path`, which may be a file to highlight. */
export function openFileBrowser(
  worktreeId: string,
  groupId: string | undefined,
  options: { path?: string; split?: TabSplitTarget } = {}
): void {
  const { path, split } = options
  void openNewTerminalTabInWorkspace(useAppStore.getState, worktreeId, groupId, {
    shell: fileBrowserShell(path),
    split
  }).catch(report)
}

/** Shows a path in the workspace's file browser, opening one when there is none. */
export function showInFileBrowser(worktreeId: string, path: string): void {
  const state = useAppStore.getState()
  const open = (state.tabsByWorktree[worktreeId] ?? []).find(
    (tab) => isFileBrowserShell(tab.shellOverride) && state.ptyIdsByTabId[tab.id]?.length
  )
  const tab = open && unifiedTab(worktreeId, open.id)
  if (!tab) {
    openFileBrowser(worktreeId, state.activeGroupIdByWorktree[worktreeId], { path })
    return
  }
  state.focusGroup(worktreeId, tab.groupId)
  state.activateTab(tab.id, { worktreeId })
  goToInFileBrowser(tab.entityId, path)
}

const unifiedTab = (worktreeId: string, terminalTabId: string) =>
  useAppStore
    .getState()
    .unifiedTabsByWorktree[worktreeId]?.find(
      (tab) => tab.contentType === 'terminal' && tab.entityId === terminalTabId
    )

/** The split each file browser last opened a file in. */
const lastOpenedIn = new Map<string, string>()

/** The split for a newly opened file: beside the browser first, then below the last one opened. */
function splitForFile(worktreeId: string, browserTabId: string, browserGroupId: string): string {
  const state = useAppStore.getState()
  const place = glideboxSetting<string>('files.openIn')
  const last = lastOpenedIn.get(browserTabId)
  const lastIsOpen = state.groupsByWorktree[worktreeId]?.some((group) => group.id === last)
  if (place === 'same') {
    return browserGroupId
  }
  if (place === 'shared' && last && lastIsOpen) {
    return last
  }
  const created =
    last && lastIsOpen
      ? state.createEmptySplitGroup(worktreeId, last, 'down', { activate: false })
      : state.createEmptySplitGroup(worktreeId, browserGroupId, 'right', { activate: false })
  return created ?? browserGroupId
}

/** Resolves once a file's tab is on screen; the main process draws it a moment after the open. */
function tabShown(worktreeId: string, path: string): Promise<void> {
  const shown = (): boolean => {
    const { openFiles, unifiedTabsByWorktree, groupsByWorktree } = useAppStore.getState()
    const ids = openFiles.filter((file) => file.filePath === path).map((file) => file.id)
    const tabs = (unifiedTabsByWorktree[worktreeId] ?? []).filter((tab) =>
      ids.includes(tab.entityId)
    )
    return tabs.some((tab) =>
      groupsByWorktree[worktreeId]?.some((group) => group.activeTabId === tab.id)
    )
  }
  return new Promise((resolve) => {
    const finish = (): void => {
      clearTimeout(expiry)
      stop()
      resolve()
    }
    const stop = subscribeAppStoreKeys(
      ['openFiles', 'unifiedTabsByWorktree', 'groupsByWorktree'],
      () => shown() && finish()
    )
    const expiry = setTimeout(finish, 2000)
    if (shown()) {
      finish()
    }
  })
}

/** Opens files as GlideBox tabs. From a file browser they get their own split and the keyboard stays there. */
export async function openFilesInGlidebox(
  worktreeId: string,
  paths: readonly string[],
  browserTabId?: string
): Promise<void> {
  const state = useAppStore.getState()
  const browserGroupId = browserTabId && unifiedTab(worktreeId, browserTabId)?.groupId
  const worktreePath = workspaceFileRoot(selectKnownWorktreeById(state, worktreeId)) ?? '/'
  let groupId = browserGroupId || state.activeGroupIdByWorktree[worktreeId]
  let created = false
  for (const path of paths) {
    const { openFiles, unifiedTabsByWorktree, focusGroup, activateTab } = useAppStore.getState()
    const ids = openFiles
      .filter((file) => file.worktreeId === worktreeId && file.filePath === path)
      .map((file) => file.id)
    const shown = unifiedTabsByWorktree[worktreeId]?.find((tab) => ids.includes(tab.entityId))
    if (shown) {
      focusGroup(worktreeId, shown.groupId)
      activateTab(shown.id, { worktreeId })
      continue
    }
    // Files marked together share the one split made for the first of them.
    if (browserTabId && browserGroupId && !created) {
      groupId = splitForFile(worktreeId, browserTabId, browserGroupId)
      created = groupId !== browserGroupId
      if (created) {
        lastOpenedIn.set(browserTabId, groupId)
      }
    }
    let opening: unknown
    try {
      await openAbsoluteTabEntryFile({
        context: { target: CLIENT_LOCAL_FILE_TARGET, worktreeId, worktreePath },
        groupId: groupId ?? '',
        operations: {
          assertAbsolutePathAllowed: () => {},
          openFile: (file, options) => {
            opening = useAppStore.getState().openFile(file, options)
          },
          statUserOpenedPath
        },
        filePath: path,
        localPlatform: 'posix',
        worktreeId,
        worktreePath
      })
      await opening
    } catch (error) {
      report(error)
      if (created && groupId) {
        useAppStore.getState().closeEmptyGroup(worktreeId, groupId)
      }
    }
  }
  if (browserTabId && browserGroupId && groupId !== browserGroupId) {
    await tabShown(worktreeId, paths.at(-1)!)
    useAppStore.getState().focusGroup(worktreeId, browserGroupId)
    focusFileList(browserTabId)
    focusTerminalTabSurface(browserTabId)
  }
}
