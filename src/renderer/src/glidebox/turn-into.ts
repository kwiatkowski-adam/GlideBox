import { toast } from 'sonner'
import { create } from 'zustand'
import { parentFolder } from '../../../shared/glidebox/file-browser'
import type { Tab } from '../../../shared/workspace-layout/tab-groups/tab-types'
import { isBotChatTab } from '@/components/bots/bot-workspace'
import { launchAgentTabShortcut } from '@/components/terminal/keyboard-shortcuts/agent-tab-shortcut-launch'
import { resolveTerminalAgentTabShortcut } from '@/components/terminal/keyboard-shortcuts/terminal-agent-tab-shortcut'
import { guardRunningTerminalClose } from '@/components/terminal/tab-lifecycle/running-terminal-close-guard'
import { closeTerminalTab } from '@/components/terminal/tab-lifecycle/terminal-tab-actions'
import { openMobileEmulatorTab } from '@/lib/simulator/launch/open-mobile-emulator-tab'
import { getSimulatorTabForWorktree } from '@/lib/simulator/tabs/ensure-simulator-tab'
import { dispatchWorkspaceTabCommand } from '@/lib/workspace/tabs/workspace-tab-commands'
import { moveTabToGroup } from '@/components/tab-bar/pane-actions/tab-move-to-pane-column'
import { reorderTabInGroup } from '@/runtime/workspace-layout/commands/tab-group-layout-owner-commands'
import { useAppStore } from '@/store/index'
import { subscribeAppStoreKeys } from '@/store/use-app-store-keys'
import { openNewTerminalTabInWorkspace } from '@/store/terminals/tabs/creation/terminal-active-workspace-creation'
import { fileBrowser } from './files/file-browser-state'
import { openFileBrowser } from './files/file-browser-tabs'
import { gitTab } from './git/git-state'
import { brainIsHere, openBrainTab } from './brain/brain-tabs'
import { openGitTab, terminalTabKind } from './git/git-tabs'
import { tabsIn, type Place } from './split-actions'

// Replaces a tab with one of another type, in the same place of the same split.

export type TurnType =
  | 'terminal'
  | 'agent'
  | 'browser'
  | 'files'
  | 'git'
  | 'brain'
  | 'markdown'
  | 'simulator'

export const TURN_TYPES: readonly { type: TurnType; label: string }[] = [
  { type: 'terminal', label: 'Terminal' },
  { type: 'agent', label: 'Agent' },
  { type: 'browser', label: 'Browser' },
  { type: 'files', label: 'File browser' },
  { type: 'git', label: 'Git' },
  { type: 'brain', label: 'Brain' },
  { type: 'markdown', label: 'Markdown file' },
  { type: 'simulator', label: 'Mobile emulator' }
]

/** The window in the middle of a split, opened by the shortcut. */
export const useTurnPicker = create<{ open: { place: Place; tab: Tab } | null }>(() => ({
  open: null
}))

/** For a split that shows nothing there is nothing to turn; its own chooser is on screen already. */
export function toggleTurnPicker(place: Place): void {
  const { active } = tabsIn(place)
  useTurnPicker.setState(({ open }) => ({
    open: open || !active || !canTurn(active) ? null : { place, tab: active }
  }))
}

export const canTurn = (tab: Tab): boolean => !isBotChatTab(tab, useAppStore.getState())

const isType = (worktreeId: string, tab: Tab, type: TurnType): boolean => {
  const kind = tab.contentType === 'terminal' ? terminalTabKind(worktreeId, tab.entityId) : null
  switch (type) {
    case 'files':
    case 'git':
    case 'brain':
    case 'terminal':
      return kind === type
    case 'agent':
      return tab.contentType === 'agent-session' || kind === 'terminal'
    case 'markdown':
      return tab.contentType === 'editor'
    case 'browser':
    case 'simulator':
      return tab.contentType === type
  }
}

/** The types on offer for a tab. `now` is what it is already; a terminal can still become an agent. */
export function turnTypes(
  worktreeId: string,
  tab: Tab
): { type: TurnType; label: string; now: boolean }[] {
  const emulator = useAppStore.getState().settings?.mobileEmulatorEnabled !== false
  const offered = TURN_TYPES.filter(
    ({ type }) => (type !== 'simulator' || emulator) && (type !== 'brain' || brainIsHere())
  )
  return offered.map((row) => ({
    ...row,
    now:
      // An open file is an editor too, and can make room for a new note.
      row.type === 'agent'
        ? tab.contentType === 'agent-session'
        : row.type !== 'markdown' && isType(worktreeId, tab, row.type)
  }))
}

/** The folder a tab is about, so a terminal becomes a file browser of the folder it was in, and back. */
async function folderOf(worktreeId: string, tab: Tab): Promise<string | undefined> {
  const state = useAppStore.getState()
  if (tab.contentType === 'terminal') {
    const kind = terminalTabKind(worktreeId, tab.entityId)
    if (kind !== 'terminal') {
      return kind === 'git'
        ? (gitTab(tab.entityId)?.repo ?? undefined)
        : kind === 'files'
          ? fileBrowser(tab.entityId)?.folder
          : undefined
    }
    const ptyId = state.ptyIdsByTabId[tab.entityId]?.[0]
    return ptyId && (await window.api.pty.getCwd(ptyId).catch(() => undefined))
  }
  const file = state.openFiles.find(({ id }) => id === tab.entityId)
  return file?.mode === 'edit' && file.filePath.startsWith('/')
    ? parentFolder(file.filePath)
    : undefined
}

async function openIn(place: Place, type: TurnType, folder: string | undefined): Promise<void> {
  const { worktreeId, groupId } = place
  const state = useAppStore.getState()
  switch (type) {
    case 'terminal':
      return openNewTerminalTabInWorkspace(useAppStore.getState, worktreeId, groupId, {
        startupCwd: folder
      })
    case 'files':
      return openFileBrowser(worktreeId, groupId, { path: folder })
    case 'git':
      return openGitTab(worktreeId, groupId)
    case 'brain':
      return openBrainTab(worktreeId, groupId)
    case 'browser':
      return state.openNewBrowserTabInActiveWorkspace(groupId)
    case 'markdown':
      await state.openNewMarkdownInActiveWorkspace(groupId)
      return
    case 'simulator': {
      // A workspace has one emulator, so one that is open elsewhere comes here.
      const open = getSimulatorTabForWorktree(worktreeId)
      if (open) {
        moveTabToGroup({ worktreeId, unifiedTabId: open.id, groupId })
        return
      }
      await openMobileEmulatorTab(worktreeId, { targetGroupId: groupId })
      return
    }
    case 'agent':
      // Launches into the focused split, as the New Agent shortcut does.
      state.focusGroup(worktreeId, groupId)
      launchAgentTabShortcut(
        worktreeId,
        resolveTerminalAgentTabShortcut({
          activeWorktreeId: worktreeId,
          keybindings: state.keybindings,
          matchShortcut: (actionId) => actionId === 'tab.newAgent'
        }),
        () => useAppStore.getState().activeGroupIdByWorktree[worktreeId] === groupId
      )
  }
}

/** Finding the installed agents can take a while the first time. */
const ARRIVES_MS = 15_000

/** The new tab, once the main process has put it in the split; null when none came. */
function arrival(
  { worktreeId, groupId }: Place,
  type: TurnType
): { tab: Promise<Tab | null>; stop: () => void } {
  const idsNow = (): Tab[] =>
    (useAppStore.getState().unifiedTabsByWorktree[worktreeId] ?? []).filter(
      (tab) => tab.groupId === groupId
    )
  const known = new Set(idsNow().map(({ id }) => id))
  let finish: (tab: Tab | null) => void = () => {}
  const tab = new Promise<Tab | null>((resolve) => {
    const look = (): void => {
      const found = idsNow().find((one) => !known.has(one.id) && isType(worktreeId, one, type))
      if (found) {
        finish(found)
      }
    }
    const unsubscribe = subscribeAppStoreKeys(['unifiedTabsByWorktree', 'tabsByWorktree'], look)
    const expiry = setTimeout(() => finish(null), ARRIVES_MS)
    finish = (found) => {
      unsubscribe()
      clearTimeout(expiry)
      resolve(found)
    }
  })
  return { tab, stop: () => finish(null) }
}

async function replace(place: Place, old: Tab, type: TurnType): Promise<void> {
  const { worktreeId, groupId } = place
  const folder = await folderOf(worktreeId, old)
  const { tab, stop } = arrival(place, type)
  try {
    await openIn(place, type, folder)
  } catch (error) {
    stop()
    throw error
  }
  const made = await tab
  const group = useAppStore
    .getState()
    .groupsByWorktree[worktreeId]?.find(({ id }) => id === groupId)
  // Nothing came, so the old tab stays.
  if (!made || !group?.tabOrder.includes(old.id)) {
    return
  }
  reorderTabInGroup(worktreeId, {
    kind: 'reorder',
    tabId: made.id,
    groupId,
    tabOrder: group.tabOrder
      .filter((id) => id !== made.id)
      .flatMap((id) => (id === old.id ? [made.id, id] : [id]))
  })
  // Last, because a split whose only tab closes is gone. Unsaved changes and pinned tabs still ask here;
  // whoever says no keeps both tabs.
  if (old.contentType === 'terminal') {
    closeTerminalTab(old.entityId, { reason: 'user', skipRunningProcessConfirm: true })
  } else {
    dispatchWorkspaceTabCommand({
      type: 'close',
      target: { kind: 'tab', worktreeId, tabId: old.id }
    })
  }
}

export function turnInto(place: Place, tab: Tab, type: TurnType): void {
  const run = (): void =>
    void replace(place, tab, type).catch((error) =>
      toast.error(error instanceof Error ? error.message : String(error))
    )
  if (tab.contentType === 'terminal') {
    // Asks before anything changes when a program still runs in it.
    guardRunningTerminalClose({
      terminalTabId: tab.entityId,
      worktreeId: place.worktreeId,
      onClose: run
    })
  } else {
    run()
  }
}
