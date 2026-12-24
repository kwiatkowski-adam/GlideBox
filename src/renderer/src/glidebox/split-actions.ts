import { toast } from 'sonner'
import {
  dividerBeside,
  evenRatios,
  neighborSplit,
  type SplitDirection
} from '../../../shared/glidebox/split-layout'
import { FLOATING_TERMINAL_WORKTREE_ID } from '../../../shared/workspace/identity/floating-workspace-id'
import type { Tab } from '../../../shared/workspace-layout/tab-groups/tab-types'
import {
  moveTabToGroup,
  moveTabToNewPaneColumn
} from '@/components/tab-bar/pane-actions/tab-move-to-pane-column'
import { activateWorkspaceTab } from '@/lib/keyboard/tab-number-shortcuts'
import { setGroupRatioThroughLayoutOwner } from '@/runtime/workspace-layout/commands/tab-group-layout-owner-commands'
import { useAppStore } from '@/store/index'
import { openNewTerminalTabInWorkspace } from '@/store/terminals/tabs/creation/terminal-active-workspace-creation'
import { openFileBrowser } from './files/file-browser-tabs'
import { openBrainTab } from './brain/brain-tabs'
import { openGitTab } from './git/git-tabs'
import { glideboxSetting } from './glidebox-store'

export type NewSplitContent =
  | 'chooser'
  | 'terminal'
  | 'browser'
  | 'markdown'
  | 'files'
  | 'git'
  | 'brain'
export type Place = { worktreeId: string; groupId: string }

/** The focused split of a workspace; the visible one when none is named. */
export function focusedSplit(worktreeId = useAppStore.getState().activeWorktreeId): Place | null {
  const state = useAppStore.getState()
  if (!worktreeId) {
    return null
  }
  const groupId =
    state.activeGroupIdByWorktree[worktreeId] ?? state.groupsByWorktree[worktreeId]?.[0]?.id
  return groupId ? { worktreeId, groupId } : null
}

/** A split's tabs in the order its tab bar shows them, and the one on screen. */
export function tabsIn({ worktreeId, groupId }: Place): { tabs: Tab[]; active: Tab | undefined } {
  const state = useAppStore.getState()
  const group = state.groupsByWorktree[worktreeId]?.find((candidate) => candidate.id === groupId)
  const own = (state.unifiedTabsByWorktree[worktreeId] ?? []).filter(
    (tab) => tab.groupId === groupId
  )
  const order = group?.tabOrder ?? []
  const tabs = own.toSorted((a, b) => order.indexOf(a.id) - order.indexOf(b.id))
  return { tabs, active: tabs.find((tab) => tab.id === group?.activeTabId) }
}

export const showsTerminal = (place: Place): boolean =>
  tabsIn(place).active?.contentType === 'terminal'

const layoutOf = ({ worktreeId }: Place) => useAppStore.getState().layoutByWorktree[worktreeId]

function neighborOf(place: Place, direction: SplitDirection): string | null {
  const layout = layoutOf(place)
  return layout ? neighborSplit(layout, place.groupId, direction) : null
}

/** Puts the keyboard into whatever a split shows, whichever tab type that is. */
function focusContent({ worktreeId, groupId }: Place): void {
  requestAnimationFrame(() => {
    // A later shortcut may have moved on; focusing here would pull the focus back.
    if (useAppStore.getState().activeGroupIdByWorktree[worktreeId] !== groupId) {
      return
    }
    const body = document.querySelector(
      `[data-tab-group-body-id="${CSS.escape(groupId)}"][data-worktree-id="${CSS.escape(worktreeId)}"]`
    )
    if (!body) {
      return
    }
    const { left, top, width, height } = body.getBoundingClientRect()
    const shown = document.elementFromPoint(left + width / 2, top + height / 2)
    const pane = shown?.closest('[data-retained-pane-host], [data-tab-group-body-id]')
    const target =
      pane?.querySelector<HTMLElement>(
        'webview, .monaco-editor textarea, [contenteditable="true"], textarea'
      ) ?? pane?.querySelector('input')
    if (target) {
      target.focus()
    } else if (document.activeElement instanceof HTMLElement) {
      // Otherwise the split just left would keep taking the keys.
      document.activeElement.blur()
    }
  })
}

export function showSplit(place: Place): void {
  const { active } = tabsIn(place)
  // An editor still loading in the split just left would take the keyboard back once it is ready.
  const { pendingEditorFocusRequest: waiting, consumeEditorFocusRequest } = useAppStore.getState()
  if (waiting && waiting.fileId !== active?.entityId) {
    consumeEditorFocusRequest(waiting.token)
  }
  if (active) {
    activateWorkspaceTab(active)
  } else {
    useAppStore.getState().focusGroup(place.worktreeId, place.groupId)
  }
  // Terminals and chats take the keyboard themselves once they are on screen.
  if (active?.contentType !== 'terminal' && active?.contentType !== 'agent-session') {
    focusContent(place)
  }
}

export function focusSplit(place: Place, direction: SplitDirection): void {
  const groupId = neighborOf(place, direction)
  if (groupId) {
    showSplit({ ...place, groupId })
  }
}

/** Into the neighbour on that side, or into a new split there when the workspace ends. */
export function moveActiveTab(place: Place, direction: SplitDirection): void {
  const { active } = tabsIn(place)
  const neighbor = neighborOf(place, direction)
  if (!active) {
    return
  }
  if (neighbor) {
    moveTabToGroup({
      worktreeId: place.worktreeId,
      unifiedTabId: active.id,
      groupId: neighbor
    })
  } else {
    moveTabToNewPaneColumn({ ...place, unifiedTabId: active.id, direction })
  }
}

/** Trades all tabs of two neighbouring splits; sizes stay where they are. */
export function swapSplit(place: Place, direction: SplitDirection): void {
  const neighbor = neighborOf(place, direction)
  if (!neighbor) {
    return
  }
  const { worktreeId, groupId } = place
  const here = tabsIn(place)
  const there = tabsIn({ worktreeId, groupId: neighbor })
  if (here.tabs.length === 0 || there.tabs.length === 0) {
    return
  }
  const state = useAppStore.getState()
  // A split closes when its last tab leaves, so a placeholder beside each keeps both positions.
  const atHere = state.createEmptySplitGroup(worktreeId, groupId, 'right', { activate: false })
  const atThere = state.createEmptySplitGroup(worktreeId, neighbor, 'right', { activate: false })
  if (!atHere || !atThere) {
    return
  }
  // Each to the front, last one first: the target reads as empty until the main process has drawn the moves.
  const send = (tabs: readonly Tab[], target: string): void => {
    for (const tab of tabs.toReversed()) {
      moveTabToGroup({ worktreeId, unifiedTabId: tab.id, groupId: target, index: 0 })
    }
  }
  send(there.tabs, atHere)
  send(here.tabs, atThere)
  whenMoved(worktreeId, [...here.tabs, ...there.tabs], [atHere, atThere], () => {
    if (there.active) {
      useAppStore.getState().activateTab(there.active.id, { worktreeId })
    }
    if (here.active) {
      useAppStore.getState().activateTab(here.active.id, { worktreeId })
    }
    showSplit({ worktreeId, groupId: atThere })
  })
}

/** Runs once every tab sits in one of these splits; gives up when the main process refuses a move. */
function whenMoved(
  worktreeId: string,
  moved: readonly Tab[],
  groupIds: readonly string[],
  then: () => void
): void {
  const arrived = (): boolean => {
    const tabs = useAppStore.getState().unifiedTabsByWorktree[worktreeId] ?? []
    return moved.every(({ id }) => {
      const tab = tabs.find((candidate) => candidate.id === id)
      return !tab || groupIds.includes(tab.groupId)
    })
  }
  if (arrived()) {
    then()
    return
  }
  const stop = useAppStore.subscribe(() => {
    if (arrived()) {
      done()
      then()
    }
  })
  const expiry = setTimeout(stop, 2000)
  const done = (): void => {
    clearTimeout(expiry)
    stop()
  }
}

export function moveDivider(place: Place, direction: SplitDirection): void {
  const layout = layoutOf(place)
  const divider = layout && dividerBeside(layout, place.groupId, direction)
  if (!divider) {
    return
  }
  const step = glideboxSetting<number>('splits.resizeStep') / 100
  const min = glideboxSetting<number>('splits.minSize') / 100
  const moved = divider.ratio + (direction === 'right' || direction === 'down' ? step : -step)
  setGroupRatioThroughLayoutOwner(
    place.worktreeId,
    divider.path,
    Math.min(1 - min, Math.max(min, moved))
  )
}

export function equalizeSplits(place: Place): void {
  const layout = layoutOf(place)
  for (const { path, ratio } of layout ? evenRatios(layout) : []) {
    setGroupRatioThroughLayoutOwner(place.worktreeId, path, ratio)
  }
}

/** Opens a new split beside `place`. Without `content`, the user's setting decides what it starts with. */
export function openSplit(
  place: Place,
  direction: SplitDirection,
  content?: NewSplitContent,
  options: { startupCwd?: string } = {}
): void {
  const { worktreeId, groupId } = place
  const state = useAppStore.getState()
  const preferred = content ?? glideboxSetting<NewSplitContent | 'auto'>('open.newSplit')
  const automatic = showsTerminal(place) ? 'terminal' : 'chooser'
  const wanted = preferred === 'auto' ? automatic : preferred
  // The floating panel has no chooser.
  const opens =
    wanted === 'chooser' && worktreeId === FLOATING_TERMINAL_WORKTREE_ID ? 'terminal' : wanted
  const split = { sourceGroupId: groupId, splitDirection: direction }
  const open = async (): Promise<void> => {
    if (opens === 'terminal') {
      await openNewTerminalTabInWorkspace(useAppStore.getState, worktreeId, groupId, {
        split,
        startupCwd: options.startupCwd
      })
    } else if (opens === 'files') {
      openFileBrowser(worktreeId, groupId, { split })
    } else if (opens === 'git') {
      openGitTab(worktreeId, groupId, { split })
    } else if (opens === 'brain') {
      openBrainTab(worktreeId, groupId, { split })
    } else if (opens === 'browser') {
      await state.openNewBrowserTabInActiveWorkspace(groupId, direction)
    } else if (opens === 'markdown') {
      const created = state.createEmptySplitGroup(worktreeId, groupId, direction)
      if (created && !(await state.openNewMarkdownInActiveWorkspace(created))) {
        useAppStore.getState().closeEmptyGroup(worktreeId, created)
      }
    } else {
      const created = state.createEmptySplitGroup(worktreeId, groupId, direction, { landing: true })
      if (created) {
        focusContent({ worktreeId, groupId: created })
      }
    }
  }
  state.recordFeatureInteraction('tab-splits')
  void open().catch((error) => toast.error(error instanceof Error ? error.message : String(error)))
}
