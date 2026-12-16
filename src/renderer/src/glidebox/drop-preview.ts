import type { TabGroupPanelGeometrySnapshot } from '@/components/tab-group/drag/tab-group-panel-split-target'
import {
  layoutAfterDrop,
  splitRects,
  type Rect,
  type SplitDirection,
  type SplitDrop
} from '../../../shared/glidebox/split-layout'
import type { TabGroupLayoutNode } from '../../../shared/workspace-layout/tab-groups/tab-types'
import { glideboxSetting } from './glidebox-store'
import { dragAnimation, type Box, type SplitMoves } from './split-motion'
import { workspaceArea } from './workspace-edge'

/** What the window shows for a hovered drop: the highlight and, in live preview, where the splits go. */
export type DropPreview = { highlight: Box; moves: SplitMoves | null }

const boxOf = ({ left, top, right, bottom }: Rect): Box => ({
  left,
  top,
  width: right - left,
  height: bottom - top
})

export function sideOf(box: Box, side: SplitDirection, share: number): Box {
  const width = side === 'left' || side === 'right' ? box.width * share : box.width
  const height = side === 'up' || side === 'down' ? box.height * share : box.height
  return {
    left: side === 'right' ? box.left + box.width - width : box.left,
    top: side === 'down' ? box.top + box.height - height : box.top,
    width,
    height
  }
}

export function previewDrop(args: {
  drop: SplitDrop
  source: { groupId: string; isOnlyTab: boolean }
  layout: TabGroupLayoutNode | undefined
  geometry: TabGroupPanelGeometrySnapshot
}): DropPreview | null {
  const { drop, source, geometry } = args
  const body = geometry.byGroupId.get(drop.groupId)?.bodyRect
  if (!body) {
    return null
  }
  const area = workspaceArea(geometry)
  if (dragAnimation() === 'live') {
    const layout = args.layout ?? { type: 'leaf' as const, groupId: drop.groupId }
    const after = layoutAfterDrop(layout, source, drop)
    const rects = splitRects(after.layout, area, glideboxSetting<number>('splits.gap'))
    const landing = rects.get(after.heldBy)
    if (landing) {
      const moves = geometry.entries.map(({ groupId }): [string, Box | null] => {
        const rect = rects.get(groupId)
        return [groupId, rect ? boxOf(rect) : null]
      })
      return { highlight: boxOf(landing), moves: new Map(moves) }
    }
  }
  if (drop.zone === 'center') {
    return { highlight: body, moves: null }
  }
  return {
    highlight:
      drop.edgeShare === undefined
        ? sideOf(body, drop.zone, 0.5)
        : sideOf(boxOf(area), drop.zone, drop.edgeShare),
    moves: null
  }
}
