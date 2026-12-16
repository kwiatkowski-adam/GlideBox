// Pure geometry over the split tree: who is next to whom, which divider moves, how to even splits out.
import {
  moveGroupLeafBeside,
  moveGroupLeafToEdge,
  removeGroupLayoutLeaf
} from '../workspace-layout/tab-groups/tab-group-layout-tree'
import type { TabGroupLayoutNode } from '../workspace-layout/tab-groups/tab-types'

export type SplitDirection = 'left' | 'right' | 'up' | 'down'
export const SPLIT_DIRECTIONS: readonly SplitDirection[] = ['left', 'right', 'up', 'down']
export type SplitRatio = { path: string; ratio: number }

export type Rect = { left: number; top: number; right: number; bottom: number }
const EPSILON = 1e-9

const join = (path: string, child: 'first' | 'second'): string =>
  path === '' ? child : `${path}.${child}`

/** Every split as a rectangle in `area`, by default a 1 x 1 workspace. */
export function splitRects(
  layout: TabGroupLayoutNode,
  area: Rect = { left: 0, top: 0, right: 1, bottom: 1 },
  gap = 0
): Map<string, Rect> {
  const rects = new Map<string, Rect>()
  const visit = (node: TabGroupLayoutNode, rect: Rect): void => {
    if (node.type === 'leaf') {
      rects.set(node.groupId, rect)
      return
    }
    const ratio = node.ratio ?? 0.5
    if (node.direction === 'horizontal') {
      const x = rect.left + (rect.right - rect.left - gap) * ratio
      visit(node.first, { ...rect, right: x })
      visit(node.second, { ...rect, left: x + gap })
    } else {
      const y = rect.top + (rect.bottom - rect.top - gap) * ratio
      visit(node.first, { ...rect, bottom: y })
      visit(node.second, { ...rect, top: y + gap })
    }
  }
  visit(layout, area)
  return rects
}

export type SplitDrop = {
  groupId: string
  zone: SplitDirection | 'center'
  /** Along that whole side of the workspace, taking this share of it. */
  edgeShare?: number
}

/** The layout a tab drop leaves behind, and the split that then holds the tab. */
export function layoutAfterDrop(
  layout: TabGroupLayoutNode,
  source: { groupId: string; isOnlyTab: boolean },
  drop: SplitDrop
): { layout: TabGroupLayoutNode; heldBy: string } {
  if (drop.zone === 'center') {
    const closes = source.isOnlyTab && source.groupId !== drop.groupId
    return {
      layout: (closes && removeGroupLayoutLeaf(layout, source.groupId)) || layout,
      heldBy: drop.groupId
    }
  }
  const heldBy = source.isOnlyTab ? source.groupId : 'new split'
  return {
    layout:
      drop.edgeShare === undefined
        ? moveGroupLeafBeside(layout, heldBy, drop.groupId, drop.zone)
        : (moveGroupLeafToEdge(layout, heldBy, drop.zone, drop.edgeShare) ?? layout),
    heldBy
  }
}

/** The split sharing the longest edge with `groupId` on that side. */
export function neighborSplit(
  layout: TabGroupLayoutNode,
  groupId: string,
  direction: SplitDirection
): string | null {
  const rects = splitRects(layout)
  const from = rects.get(groupId)
  if (!from) {
    return null
  }
  let best: string | null = null
  let longest = EPSILON
  for (const [id, to] of rects) {
    const sideways = direction === 'left' || direction === 'right'
    const distance = {
      left: from.left - to.right,
      right: to.left - from.right,
      up: from.top - to.bottom,
      down: to.top - from.bottom
    }[direction]
    const shared = sideways
      ? Math.min(from.bottom, to.bottom) - Math.max(from.top, to.top)
      : Math.min(from.right, to.right) - Math.max(from.left, to.left)
    if (Math.abs(distance) <= EPSILON && shared > longest) {
      best = id
      longest = shared
    }
  }
  return best
}

/** The closest divider around `groupId` that moves along `direction`. */
export function dividerBeside(
  layout: TabGroupLayoutNode,
  groupId: string,
  direction: SplitDirection
): SplitRatio | null {
  const axis = direction === 'left' || direction === 'right' ? 'horizontal' : 'vertical'
  let found: SplitRatio | null = null
  const visit = (node: TabGroupLayoutNode, path: string): boolean => {
    if (node.type === 'leaf') {
      return node.groupId === groupId
    }
    const holds = visit(node.first, join(path, 'first')) || visit(node.second, join(path, 'second'))
    if (holds && !found && node.direction === axis) {
      found = { path, ratio: node.ratio ?? 0.5 }
    }
    return holds
  }
  visit(layout, '')
  return found
}

/** Ratios that give every column in a row of columns, and every row in a stack, the same size. */
export function evenRatios(layout: TabGroupLayoutNode): SplitRatio[] {
  const ratios: SplitRatio[] = []
  const count = (node: TabGroupLayoutNode, axis: 'horizontal' | 'vertical'): number => {
    if (node.type === 'leaf') {
      return 1
    }
    const first = count(node.first, axis)
    const second = count(node.second, axis)
    return node.direction === axis ? first + second : Math.max(first, second)
  }
  const visit = (node: TabGroupLayoutNode, path: string): void => {
    if (node.type === 'leaf') {
      return
    }
    const first = count(node.first, node.direction)
    ratios.push({ path, ratio: first / (first + count(node.second, node.direction)) })
    visit(node.first, join(path, 'first'))
    visit(node.second, join(path, 'second'))
  }
  visit(layout, '')
  return ratios
}
