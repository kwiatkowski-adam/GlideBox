import { toast } from 'sonner'
import type { DetachTerminalPaneToNewTab } from '@/components/terminal-pane/layout/detach/terminal-pane-tab-detach'
import { getTabGroupBodyRect } from '@/components/tab-group/drag/tab-group-panel-split-target'
import { resolvePaneColumnEdgeZone } from '@/components/tab-group/drag/tab-drop-zone'
import type { PaneExternalDropTarget } from '@/lib/pane-manager/pane-manager-types'
import type { PaneManager } from '@/lib/pane-manager/pane-manager'
import { useAppStore } from '@/store/index'
import { sideOf } from './drop-preview'
import type { SplitDirection } from '../../../shared/glidebox/split-layout'
import type { TerminalPaneLayoutNode } from '../../../shared/workspace-layout/terminal-tab-types'

// Orca can also split a terminal inside its own tab. These move such panes out into real splits, with their running sessions.

const EVENT = 'glidebox:panes-to-splits'

function activeTerminalTabId(worktreeId: string, groupId: string): string | null {
  const state = useAppStore.getState()
  const activeId = state.groupsByWorktree[worktreeId]?.find((g) => g.id === groupId)?.activeTabId
  const tab = state.unifiedTabsByWorktree[worktreeId]?.find((entry) => entry.id === activeId)
  return tab?.contentType === 'terminal' ? tab.entityId : null
}

export function hasTerminalPanes(worktreeId: string, groupId: string): boolean {
  const tabId = activeTerminalTabId(worktreeId, groupId)
  const root = tabId && useAppStore.getState().terminalLayoutsByTabId[tabId]?.root
  return Boolean(root && root.type === 'split')
}

export function requestPanesToSplits(place: { worktreeId: string; groupId: string }): void {
  const tabId = activeTerminalTabId(place.worktreeId, place.groupId)
  if (tabId && hasTerminalPanes(place.worktreeId, place.groupId)) {
    window.dispatchEvent(new CustomEvent(EVENT, { detail: { tabId, groupId: place.groupId } }))
  }
}

const firstLeaf = (node: TerminalPaneLayoutNode): string =>
  node.type === 'leaf' ? node.leafId : firstLeaf(node.first)

/** One move per pane after the first: the split to open beside, the side, and the pane that goes there. */
export function planPaneMoves(
  root: TerminalPaneLayoutNode
): { leafId: string; besideLeafId: string; direction: SplitDirection }[] {
  if (root.type === 'leaf') {
    return []
  }
  return [
    // Outer splits first, so each new split takes the whole side its panes had.
    {
      leafId: firstLeaf(root.second),
      besideLeafId: firstLeaf(root.first),
      direction: root.direction === 'vertical' ? 'right' : 'down'
    },
    ...planPaneMoves(root.first),
    ...planPaneMoves(root.second)
  ]
}

/** Detaches one pane into a new split; the split closes again when the pane could not move. */
async function detachIntoSplit(args: {
  worktreeId: string
  sourcePaneId: number
  besideGroupId: string
  direction: SplitDirection
  detach: DetachTerminalPaneToNewTab
}): Promise<string | null> {
  const { worktreeId, sourcePaneId, besideGroupId, direction, detach } = args
  const state = useAppStore.getState()
  const groupId = state.createEmptySplitGroup(worktreeId, besideGroupId, direction)
  if (!groupId) {
    return null
  }
  const moved = await detach(sourcePaneId, { groupId }).catch((error) => {
    console.warn('[glidebox] pane could not become a split', error)
    return null
  })
  if (!moved) {
    useAppStore.getState().closeEmptyGroup(worktreeId, groupId)
    return null
  }
  return groupId
}

export function listenForPanesToSplits(args: {
  tabId: string
  worktreeId: string
  getManager: () => PaneManager | null
  detach: DetachTerminalPaneToNewTab
}): () => void {
  const { tabId, worktreeId, getManager, detach } = args
  const onRequest = (event: Event): void => {
    const detail = (event as CustomEvent<{ tabId: string; groupId: string }>).detail
    const root = useAppStore.getState().terminalLayoutsByTabId[tabId]?.root
    if (detail.tabId !== tabId || !root) {
      return
    }
    void (async () => {
      const groupOfLeaf = new Map([[firstLeaf(root), detail.groupId]])
      for (const { leafId, besideLeafId, direction } of planPaneMoves(root)) {
        const manager = getManager()
        const pane = manager?.getPanes().find(({ id }) => manager.getLeafId(id) === leafId)
        const besideGroupId = groupOfLeaf.get(besideLeafId)
        const groupId =
          pane && besideGroupId
            ? await detachIntoSplit({
                worktreeId,
                sourcePaneId: pane.id,
                besideGroupId,
                direction,
                detach
              })
            : null
        if (!groupId) {
          // The rest stays as panes in the tab they were in.
          toast.error('Some terminal panes could not become splits.')
          return
        }
        groupOfLeaf.set(leafId, groupId)
      }
    })()
  }
  window.addEventListener(EVENT, onRequest)
  return () => window.removeEventListener(EVENT, onRequest)
}

type PaneSplitDropTarget = PaneExternalDropTarget & {
  /** No direction: into that split's tab bar, as a tab of its own. */
  onSplit: { groupId: string; direction: SplitDirection | null }
}

/** The split under a dragged pane. Its own tab is left out: there a drop rearranges the panes. */
export function resolvePaneSplitDropTarget(args: {
  worktreeId: string
  tabId: string
  clientX: number
  clientY: number
}): PaneSplitDropTarget | null {
  const { worktreeId, tabId, clientX, clientY } = args
  const state = useAppStore.getState()
  for (const { id: groupId } of state.groupsByWorktree[worktreeId] ?? []) {
    const rect = getTabGroupBodyRect(groupId, worktreeId)
    if (
      !rect ||
      clientX < rect.left ||
      clientX > rect.right ||
      clientY < rect.top ||
      clientY > rect.bottom ||
      activeTerminalTabId(worktreeId, groupId) === tabId
    ) {
      continue
    }
    const direction = resolvePaneColumnEdgeZone(rect, { x: clientX, y: clientY }, false)
    const box = direction ? sideOf(rect, direction, 0.5) : rect
    return {
      id: `${groupId}:${direction ?? 'center'}`,
      rect: new DOMRect(box.left, box.top, box.width, box.height),
      overlayKind: 'area',
      onSplit: { groupId, direction }
    }
  }
  return null
}

const isSplitDrop = (target: PaneExternalDropTarget): target is PaneSplitDropTarget =>
  'onSplit' in target

export function dropPaneOnSplit(
  sourcePaneId: number,
  target: PaneExternalDropTarget,
  worktreeId: string,
  detach: DetachTerminalPaneToNewTab
): boolean {
  if (!isSplitDrop(target)) {
    return false
  }
  const { groupId, direction } = target.onSplit
  if (direction) {
    void detachIntoSplit({ worktreeId, sourcePaneId, besideGroupId: groupId, direction, detach })
  } else {
    void detach(sourcePaneId, { groupId }).catch((error) =>
      console.warn('[glidebox] pane could not become a tab', error)
    )
  }
  return true
}
