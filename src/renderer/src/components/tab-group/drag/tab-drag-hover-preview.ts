import { useCallback, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import type { DragMoveEvent, DragOverEvent } from '@dnd-kit/core'
import { useAppStore } from '../../../store/index'
import type { useHoveredTabInsertion } from './tab-insertion'
import type { TabDragActivationSnapshot } from '../../../store/slices/tabs/tabs-slice-contract'
import { resolveDragPreviewTabId } from './tab-drag-preview-target'
import { getDragPointer } from './tab-drag-pointer'
import {
  findTabGroupPanelUnderPointer,
  resolveActivePaneColumnSplitTarget,
  type TabGroupPanelGeometrySnapshot
} from './tab-group-panel-split-target'
import { isTabDragData, type TabDragItemData } from './tab-drag-data'
import { previewDrop, type DropPreview } from '@/glidebox/drop-preview'
import { previewSplits } from '@/glidebox/split-motion'
import { createEdgeHold } from '@/glidebox/workspace-edge'
import type { SplitDrop } from '../../../../../shared/glidebox/split-layout'

export type HoveredTabDropTarget = SplitDrop & DropPreview

/** The split whose body is under the pointer, where a drop adds the tab to its tab bar. */
function centerDropUnder(
  worktreeId: string,
  pointer: { x: number; y: number },
  geometry: TabGroupPanelGeometrySnapshot
): SplitDrop | null {
  const groupId = findTabGroupPanelUnderPointer(worktreeId, pointer, { geometry })?.groupId
  const body = groupId && geometry.byGroupId.get(groupId)?.bodyRect
  return body &&
    pointer.x >= body.left &&
    pointer.x <= body.right &&
    pointer.y >= body.top &&
    pointer.y <= body.bottom
    ? { groupId, zone: 'center' }
    : null
}

/** Derive preview activation and pane-column targeting; keep insertion policy in the injected tabInsertion. */
export function useTabDragHoverPreview({
  worktreeId,
  preDragActivationSnapshotRef,
  dragGeometryRef,
  tabInsertion
}: {
  worktreeId: string
  preDragActivationSnapshotRef: RefObject<TabDragActivationSnapshot | null>
  dragGeometryRef: RefObject<TabGroupPanelGeometrySnapshot | null>
  tabInsertion: ReturnType<typeof useHoveredTabInsertion>
}): {
  clear: () => void
  handleDragUpdate: (event: DragMoveEvent | DragOverEvent) => void
  hoveredDropTarget: HoveredTabDropTarget | null
} {
  const [hoveredDropTarget, setHoveredDropTarget] = useState<HoveredTabDropTarget | null>(null)
  const [edgeHold] = useState(createEdgeHold)
  const lastPreviewRef = useRef<{ groupId: string; tabId: string | null } | null>(null)
  const lastHoveredTabPreviewRef = useRef<{ groupId: string; tabId: string } | null>(null)

  const updateDragPreviewActivation = useCallback(
    (event: DragMoveEvent | DragOverEvent, activeData: TabDragItemData) => {
      const snapshot = preDragActivationSnapshotRef.current
      if (!snapshot) {
        return
      }

      const overData = event.over?.data.current
      if (isTabDragData(overData) && overData.unifiedTabId !== activeData.unifiedTabId) {
        lastHoveredTabPreviewRef.current = {
          groupId: overData.groupId,
          tabId: overData.unifiedTabId
        }
      }

      const preview = resolveDragPreviewTabId({
        activeDrag: activeData,
        overData,
        preDragActiveTabIdByGroup: snapshot.activeTabIdByGroup,
        lastHoveredTabPreview: lastHoveredTabPreviewRef.current
      })
      const lastPreview = lastPreviewRef.current
      if (lastPreview?.groupId === preview.groupId && lastPreview.tabId === preview.tabId) {
        return
      }
      lastPreviewRef.current = preview
      useAppStore.getState().previewDragActiveTab({
        worktreeId,
        groupId: preview.groupId,
        tabId: preview.tabId,
        activeGroupId: preview.groupId
      })
    },
    [preDragActivationSnapshotRef, worktreeId]
  )

  const updateHoveredDropTarget = useCallback(
    (drop: SplitDrop | null, activeData: TabDragItemData) => {
      setHoveredDropTarget((prev) => {
        const geometry = dragGeometryRef.current
        if (!drop || !geometry) {
          return null
        }
        if (
          prev?.groupId === drop.groupId &&
          prev.zone === drop.zone &&
          prev.edgeShare === drop.edgeShare
        ) {
          return prev
        }
        const { groupsByWorktree, layoutByWorktree } = useAppStore.getState()
        const source = groupsByWorktree[worktreeId]?.find(({ id }) => id === activeData.groupId)
        const preview = previewDrop({
          drop,
          source: { groupId: activeData.groupId, isOnlyTab: source?.tabOrder.length === 1 },
          layout: layoutByWorktree[worktreeId],
          geometry
        })
        return preview && { ...drop, ...preview }
      })
    },
    [dragGeometryRef, worktreeId]
  )

  const handleDragUpdate = useCallback(
    (event: DragMoveEvent | DragOverEvent) => {
      const activeData = event.active.data.current
      if (!isTabDragData(activeData) || activeData.worktreeId !== worktreeId) {
        return
      }
      updateDragPreviewActivation(event, activeData)

      const geometry = dragGeometryRef.current
      const update = (): void => {
        const state = useAppStore.getState()
        const splitTarget = resolveActivePaneColumnSplitTarget({
          event,
          groupsByWorktree: state.groupsByWorktree,
          layoutByWorktree: state.layoutByWorktree,
          worktreeId,
          getDragPointer,
          geometry
        })
        const pointer = getDragPointer(event)
        const center =
          !splitTarget && pointer && geometry
            ? centerDropUnder(worktreeId, pointer, geometry)
            : null
        updateHoveredDropTarget(splitTarget ?? center, activeData)
        if (splitTarget) {
          tabInsertion.clear()
        } else {
          tabInsertion.update(event)
        }
      }
      const pointer = getDragPointer(event)
      if (geometry && pointer) {
        edgeHold.follow(geometry, pointer, update)
      }
      update()
    },
    [
      dragGeometryRef,
      edgeHold,
      tabInsertion,
      updateDragPreviewActivation,
      updateHoveredDropTarget,
      worktreeId
    ]
  )

  const moves = hoveredDropTarget?.moves ?? null
  useLayoutEffect(() => previewSplits(worktreeId, moves), [moves, worktreeId])
  useLayoutEffect(() => edgeHold.stop, [edgeHold])

  const clear = useCallback(() => {
    edgeHold.stop()
    setHoveredDropTarget(null)
    lastPreviewRef.current = null
    lastHoveredTabPreviewRef.current = null
  }, [edgeHold])

  return { clear, handleDragUpdate, hoveredDropTarget }
}
