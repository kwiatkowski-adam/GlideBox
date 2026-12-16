import { SYNC_FIT_PANES_EVENT } from '@/constants/terminal'
import { shouldUseCssAnchorPositioning } from '@/components/tab-group/retained-pane/RetainedPaneHost'
import { tabGroupBodyAnchorName } from '@/components/tab-group/retained-pane/tab-group-body-anchor'
import { useAppStore } from '@/store/index'
import { glideboxSetting } from './glidebox-store'

// Slides splits with transforms only: a terminal gets its new size once, when the layout changes, not on every frame.

export type Box = { left: number; top: number; width: number; height: number }
/** Where each split is drawn; null hides it. */
export type SplitMoves = ReadonlyMap<string, Box | null>

type RestingSplit = { groupId: string; panel: HTMLElement; panelBox: Box; bodyBox: Box }

/** A little longer than --gb-motion in glidebox.css. */
const SETTLE_MS = 260
/** The main process answers a drop within about 40 ms; a later layout change is not that drop's. */
const DROP_EXPIRES_MS = 1000
const HOLD_VARIABLES = ['--gb-x', '--gb-y', '--gb-w', '--gb-h'] as const

let resting: RestingSplit[] = []
let previewed: SplitMoves | null = null
let settleTimer = 0
let drop: {
  worktreeId: string
  tabId: string
  landing: Box | null
  boxes: Map<string, Box>
  at: number
} | null = null

export function dragAnimation(): 'highlight' | 'splits' | 'live' {
  // Without CSS anchors, live panes measure their split instead and would not follow it.
  return matchMedia('(prefers-reduced-motion: reduce)').matches || !shouldUseCssAnchorPositioning()
    ? 'highlight'
    : glideboxSetting('drag.animation')
}

function measure(worktreeId: string): RestingSplit[] {
  const bodies = document.querySelectorAll<HTMLElement>(
    `[data-tab-group-body-id][data-worktree-id="${CSS.escape(worktreeId)}"]`
  )
  return [...bodies].flatMap((body) => {
    const groupId = body.dataset.tabGroupBodyId
    const panel = body.parentElement
    const panelBox = panel?.getBoundingClientRect()
    return groupId && panel && panelBox && panelBox.width > 0 && panelBox.height > 0
      ? [{ groupId, panel, panelBox, bodyBox: body.getBoundingClientRect() }]
      : []
  })
}

/** Terminals, pages and the like, which are drawn above the splits and anchored to them. */
function livePanesOf(groupId: string): HTMLElement[] {
  const anchor = tabGroupBodyAnchorName(groupId)
  return [...document.querySelectorAll<HTMLElement>('[style*="position-anchor"]')].filter(
    (pane) => pane.style.getPropertyValue('position-anchor') === anchor && pane.offsetParent
  )
}

/** Chromium moves and resizes anchored elements with their anchor's transform, so a moving pane lets go of it. */
function letGoOfAnchor(pane: HTMLElement, box: Box): void {
  const parent = pane.offsetParent
  if (!parent || 'gbHeld' in pane.dataset) {
    return
  }
  const base = parent.getBoundingClientRect()
  const values = [
    box.left - base.left - parent.clientLeft,
    box.top - base.top - parent.clientTop,
    box.width,
    box.height
  ]
  HOLD_VARIABLES.forEach((name, index) => pane.style.setProperty(name, `${values[index]}px`))
  pane.dataset.gbHeld = ''
}

/** Content keeps its size and is cropped to the box, so text never stretches. */
function draw(split: RestingSplit, at: Box | null | undefined, instantly = false): void {
  const { panel, panelBox, bodyBox, groupId } = split
  const to = at ?? panelBox
  const right = (box: Box): number => box.left + box.width
  const bottom = (box: Box): number => box.top + box.height
  // A tab bar on the right or bottom stays at that side of the box.
  const x =
    right(panelBox) - right(bodyBox) > 1 ? right(to) - right(panelBox) : to.left - panelBox.left
  const y =
    bottom(panelBox) - bottom(bodyBox) > 1 ? bottom(to) - bottom(panelBox) : to.top - panelBox.top
  const place = (node: HTMLElement, own: Box): void => {
    const crop = [
      to.top - own.top - y,
      right(own) + x - right(to),
      bottom(own) + y - bottom(to),
      to.left - own.left - x
    ].map((px) => `${Math.max(0, px)}px`)
    node.dataset.gbMove = at === null ? 'hidden' : ''
    node.style.transition = instantly ? 'none' : ''
    node.style.transform = `translate(${x}px, ${y}px)`
    node.style.clipPath = `inset(${crop.join(' ')})`
  }
  panel.closest('[data-split-tree]')?.setAttribute('data-gb-moving', '')
  for (const pane of livePanesOf(groupId)) {
    letGoOfAnchor(pane, bodyBox)
    place(pane, bodyBox)
  }
  place(panel, panelBox)
}

/** Puts every split at its starting box, so that the next draw animates from there. */
function drawStart(boxOf: (split: RestingSplit) => Box | undefined): void {
  resting.forEach((split) => draw(split, boxOf(split), true))
  // Reading layout is what makes the browser take these as the start.
  void document.body.offsetWidth
}

function release(): void {
  window.clearTimeout(settleTimer)
  for (const node of document.querySelectorAll<HTMLElement>('[data-gb-move]')) {
    delete node.dataset.gbMove
    delete node.dataset.gbHeld
    node.style.transform = ''
    node.style.clipPath = ''
    node.style.transition = ''
    HOLD_VARIABLES.forEach((name) => node.style.removeProperty(name))
  }
  for (const tree of document.querySelectorAll('[data-gb-moving]')) {
    tree.removeAttribute('data-gb-moving')
  }
  resting = []
}

/** Ends any motion at once, so that splits measure as laid out. */
export function settleSplits(): void {
  if (resting.length > 0) {
    release()
    // A terminal that skipped a fit while its split was moving catches up.
    window.dispatchEvent(new Event(SYNC_FIT_PANES_EVENT))
  }
}

function slideHome(): void {
  resting.forEach((split) => draw(split, undefined))
  window.clearTimeout(settleTimer)
  settleTimer = window.setTimeout(settleSplits, SETTLE_MS)
}

/** Live preview: draws the splits where a drop would put them; null lets them slide back. */
export function previewSplits(worktreeId: string, moves: SplitMoves | null): void {
  previewed = moves
  if (!moves) {
    if (resting.length > 0) {
      slideHome()
    }
    return
  }
  window.clearTimeout(settleTimer)
  if (resting.length === 0) {
    resting = measure(worktreeId)
    drawStart(() => undefined)
  }
  resting.forEach((split) => draw(split, moves.get(split.groupId)))
}

/** Call right before a drop is sent. `landing` is where a new split appears, if the drop makes one. */
export function rememberSplits(worktreeId: string, tabId: string, landing: Box | null): void {
  if (dragAnimation() === 'highlight') {
    return
  }
  const boxes = new Map(
    measure(worktreeId).map(({ groupId, panelBox }) => [
      groupId,
      previewed?.get(groupId) ?? panelBox
    ])
  )
  drop = { worktreeId, tabId, landing, boxes, at: performance.now() }
}

/** Call when a new layout is in the page but not painted yet: slides the splits there from where they were. */
export function slideSplitsIntoLayout(worktreeId: string): void {
  const from = drop
  if (!from || from.worktreeId !== worktreeId) {
    return
  }
  drop = null
  if (performance.now() - from.at > DROP_EXPIRES_MS) {
    return
  }
  release()
  resting = measure(worktreeId)
  const holder = useAppStore
    .getState()
    .groupsByWorktree[worktreeId]?.find((group) => group.tabOrder.includes(from.tabId))?.id
  drawStart(({ groupId }) => {
    const landed = groupId === holder ? from.landing : null
    return landed ?? from.boxes.get(groupId)
  })
  slideHome()
}
