import type { TabGroupPanelGeometrySnapshot } from '@/components/tab-group/drag/tab-group-panel-split-target'
import type { Rect, SplitDirection } from '../../../shared/glidebox/split-layout'

// Holding a dragged tab at an outer edge of the splits offers that whole side of the workspace.

const HOLD_MS = 300
const EDGE_PX = 24
/** A tab bar on that side keeps the rest of its width for reordering. */
const EDGE_OVER_TAB_BAR_PX = 8
/** How far the pointer may drift along the edge and still count as held. */
const DRIFT_PX = 12
/** Once offered, the side stays offered this much further in. */
const RELEASE_PX = 24

type Point = { x: number; y: number }

/** The box around all splits. */
export function workspaceArea({ entries }: TabGroupPanelGeometrySnapshot): Rect {
  const panels = entries.map((entry) => entry.panelRect)
  return {
    left: Math.min(...panels.map((rect) => rect.left)),
    top: Math.min(...panels.map((rect) => rect.top)),
    right: Math.max(...panels.map((rect) => rect.right)),
    bottom: Math.max(...panels.map((rect) => rect.bottom))
  }
}

/** The edge under the pointer. A pointer past the splits still counts, so a hard throw does not miss. */
export function edgeUnder(
  geometry: TabGroupPanelGeometrySnapshot,
  pointer: Point
): SplitDirection | null {
  const first = geometry.entries[0]
  if (!first) {
    return null
  }
  const area = workspaceArea(geometry)
  const { panelRect, bodyRect } = first
  const reach = (tabBarPx: number): number => (tabBarPx > 1 ? EDGE_OVER_TAB_BAR_PX : EDGE_PX)
  // How far inside its band the pointer is; the deepest one wins in a corner.
  const depths: [SplitDirection, number][] = [
    ['left', area.left + reach(bodyRect.left - panelRect.left) - pointer.x],
    ['right', pointer.x - area.right + reach(panelRect.right - bodyRect.right)],
    ['up', area.top + reach(bodyRect.top - panelRect.top) - pointer.y],
    ['down', pointer.y - area.bottom + reach(panelRect.bottom - bodyRect.bottom)]
  ]
  const slack = (edge: SplitDirection): number => (geometry.heldEdge === edge ? RELEASE_PX : 0)
  const [edge, depth] = depths.reduce((best, next) =>
    next[1] + slack(next[0]) > best[1] + slack(best[0]) ? next : best
  )
  return depth + slack(edge) >= 0 ? edge : null
}

/** Sets `heldEdge` on the drag's geometry once the pointer rests at an edge, and clears it when it leaves. */
export function createEdgeHold(): {
  follow: (geometry: TabGroupPanelGeometrySnapshot, pointer: Point, onHeld: () => void) => void
  stop: () => void
} {
  let waiting: { edge: SplitDirection; along: number; timer: number } | null = null
  const stop = (): void => {
    window.clearTimeout(waiting?.timer)
    waiting = null
  }
  return {
    stop,
    follow(geometry, pointer, onHeld) {
      const edge = edgeUnder(geometry, pointer)
      if (edge && edge === geometry.heldEdge) {
        return
      }
      geometry.heldEdge = undefined
      const along = edge === 'left' || edge === 'right' ? pointer.y : pointer.x
      if (edge && edge === waiting?.edge && Math.abs(along - waiting.along) <= DRIFT_PX) {
        return
      }
      stop()
      if (edge) {
        const timer = window.setTimeout(() => {
          waiting = null
          geometry.heldEdge = edge
          onHeld()
        }, HOLD_MS)
        waiting = { edge, along, timer }
      }
    }
  }
}
