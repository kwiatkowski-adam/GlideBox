import type {
  ActivePaneColumnSplitTarget,
  TabGroupPanelGeometrySnapshot
} from '@/components/tab-group/drag/tab-group-panel-split-target'
import type { TabDragItemData } from '@/components/tab-group/drag/tab-drag-data'
import {
  isDesktopCreatedTabInFrameDrawnServerWorkspace,
  serverTabCount
} from '@/store/workspace-layout/frames/frame-drawn-desktop-created-tabs'
import { isPaneColumnSplitDropNoOp } from '../../../shared/workspace-layout/tab-groups/pane-column-split-drop-no-op'
import type {
  TabGroup,
  TabGroupLayoutNode
} from '../../../shared/workspace-layout/tab-groups/tab-types'
import { glideboxSetting } from './glidebox-store'

/** The whole side of the workspace a drag is held at; null when the tab has the workspace to itself. */
export function resolveHeldEdgeSplit(args: {
  activeDrag: TabDragItemData
  geometry: TabGroupPanelGeometrySnapshot
  groupsByWorktree: Record<string, TabGroup[]>
  layout: TabGroupLayoutNode | undefined
  worktreeId: string
}): ActivePaneColumnSplitTarget | null {
  const { activeDrag, geometry, groupsByWorktree, layout, worktreeId } = args
  const source = groupsByWorktree[worktreeId]?.find((group) => group.id === activeDrag.groupId)
  if (
    !geometry.heldEdge ||
    !source ||
    isDesktopCreatedTabInFrameDrawnServerWorkspace(worktreeId, activeDrag.unifiedTabId)
  ) {
    return null
  }
  // Any other group will do: the command needs one that outlives the move.
  const groupId =
    geometry.entries.find((entry) => entry.groupId !== source.id)?.groupId ?? source.id
  const edgeShare = glideboxSetting<number>('drag.edgeSize') / 100
  return isPaneColumnSplitDropNoOp({
    sourceGroupId: source.id,
    targetGroupId: groupId,
    splitDirection: geometry.heldEdge,
    sourceTabCount: serverTabCount(worktreeId, source.tabOrder),
    layout,
    edgeShare
  })
    ? null
    : { groupId, zone: geometry.heldEdge, edgeShare }
}
