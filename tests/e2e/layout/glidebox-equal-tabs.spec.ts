// GlideBox's core rule: any tab type goes next to any tab type, on any side, by shortcut, and nothing running is lost.
import { mkdirSync } from 'node:fs'
import path from 'node:path'
import type { Locator, Page } from '@stablyai/playwright-test'
import { expect } from '@stablyai/playwright-test'
import { test } from '../desktop/electron-fixtures/orca-app'
import {
  attachRepoAndOpenTerminal,
  createRestartSession
} from '../desktop/electron-fixtures/orca-restart'
import { waitForActiveWorktree, waitForSessionReady } from '../desktop/renderer-probes/store'
import { createSeededTestRepo } from '../workspaces/repository-fixtures/seeded-test-repo'
import { cleanupTestRepository } from '../global-teardown'
import { waitForActiveTerminalManager } from '../terminal/layout/terminal-pane-operations'
import { neighborSplit, type SplitDirection } from '../../../src/shared/glidebox/split-layout'
import type { TabGroupLayoutNode } from '../../../src/shared/workspace-layout/tab-groups/tab-types'

test.skip(process.platform !== 'darwin', 'GlideBox binds its split shortcuts on macOS only')

const SHOTS = process.env.GLIDEBOX_SHOTS
const CONTENT = { terminal: 'terminal', browser: 'browser', markdown: 'editor' } as const
type Content = keyof typeof CONTENT
const SPLIT_KEYS: Record<SplitDirection, string> = {
  right: 'Meta+d',
  down: 'Meta+Shift+D',
  left: 'Meta+Alt+Shift+ArrowLeft',
  up: 'Meta+Alt+Shift+ArrowUp'
}
const ARROW = { right: 'ArrowRight', left: 'ArrowLeft', up: 'ArrowUp', down: 'ArrowDown' } as const

type Snapshot = {
  layout: TabGroupLayoutNode
  focused: string
  groups: { id: string; tabs: string[]; type: string | null; entity: string | null }[]
  ptys: string[]
}

async function snapshot(page: Page): Promise<Snapshot> {
  return page.evaluate(() => {
    const state = window.__store!.getState()
    const id = state.activeWorktreeId!
    const tabs = state.unifiedTabsByWorktree[id] ?? []
    return {
      layout: state.layoutByWorktree[id]!,
      focused: state.activeGroupIdByWorktree[id]!,
      groups: (state.groupsByWorktree[id] ?? []).map((group) => {
        const active = tabs.find((tab) => tab.id === group.activeTabId)
        return {
          id: group.id,
          tabs: group.tabOrder,
          type: active?.contentType ?? null,
          entity: active?.entityId ?? null
        }
      }),
      ptys: (state.tabsByWorktree[id] ?? []).flatMap((tab) => (tab.ptyId ? [tab.ptyId] : []))
    }
  })
}

const configure = (page: Page, changes: Record<string, unknown>): Promise<unknown> =>
  page.evaluate((patch) => window.api.glidebox!.patch(patch), changes)

async function shoot(page: Page, name: string): Promise<void> {
  if (SHOTS) {
    mkdirSync(SHOTS, { recursive: true })
    await page.screenshot({ path: path.join(SHOTS, `${name}.png`), scale: 'css' })
  }
}

/** Presses the split shortcut and returns the group it made. */
async function split(page: Page, direction: SplitDirection, content: Content): Promise<string> {
  await configure(page, { 'open.newSplit': content })
  const before = await snapshot(page)
  await press(page, SPLIT_KEYS[direction])
  let made: string | undefined
  await expect
    .poll(
      async () => {
        const now = await snapshot(page)
        made = now.groups.find(
          (group) => !before.groups.some((old) => old.id === group.id) && group.type
        )?.id
        return made && now.focused === made
          ? [
              neighborSplit(now.layout, before.focused, direction) === made,
              now.groups.find((g) => g.id === made)?.type
            ]
          : null
      },
      { timeout: 20_000, message: `${content} ${direction}` }
    )
    .toEqual([true, CONTENT[content]])
  return made!
}

async function dragTo(page: Page, from: Locator, x: number, y: number): Promise<void> {
  const box = (await from.boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width / 2 + 12, box.y + box.height / 2 + 12, { steps: 4 })
  await page.mouse.move(x, y, { steps: 12 })
  // ast-grep-ignore: test-no-real-time-wait -- the drop must come after the hover has settled
  await page.waitForTimeout(150)
  await page.mouse.up()
}

/** At a person's pace: an editor that just opened still takes the keyboard for about 0.1 s. */
async function press(page: Page, keys: string): Promise<void> {
  // ast-grep-ignore: test-no-real-time-wait -- the pause is the point: a person does not type at once
  await page.waitForTimeout(250)
  await page.keyboard.press(keys)
}

async function ready(page: Page): Promise<void> {
  await waitForSessionReady(page)
  await waitForActiveWorktree(page)
  await waitForActiveTerminalManager(page)
  await expect.poll(async () => (await snapshot(page)).ptys.length, { timeout: 30_000 }).toBe(1)
}

test('every tab type opens on every side of every tab type', async ({ orcaPage: page }) => {
  // Starts the whole app, and drives it at a person's pace.
  test.setTimeout(300_000)
  await ready(page)
  const start = await snapshot(page)
  const firstPty = start.ptys[0]

  for (const source of ['terminal', 'browser', 'markdown'] as const) {
    if (source !== 'terminal') {
      // Leaves one split showing `source`, focused.
      await split(page, 'right', source)
    }
    for (const content of ['terminal', 'browser', 'markdown'] as const) {
      for (const direction of ['right', 'down', 'left', 'up'] as const) {
        const here = (await snapshot(page)).focused
        const made = await split(page, direction, content)
        await page.evaluate((id) => {
          const state = window.__store!.getState()
          const worktree = state.activeWorktreeId!
          for (const tab of state.unifiedTabsByWorktree[worktree] ?? []) {
            if (tab.groupId === id) {
              state.closeUnifiedTab(tab.id)
            }
          }
          state.closeEmptyGroup(worktree, id)
        }, made)
        await expect
          .poll(async () => (await snapshot(page)).groups.some((group) => group.id === made))
          .toBe(false)
        await page.locator(`[data-tab-group-strip-id="${here}"] [data-tab-id]`).first().click()
        await expect.poll(async () => (await snapshot(page)).focused).toBe(here)
      }
    }
  }
  expect((await snapshot(page)).ptys).toContain(firstPty)
})

test('moves, swaps, focuses, resizes and equalizes by shortcut', async ({ orcaPage: page }) => {
  // Starts the whole app, and drives it at a person's pace.
  test.setTimeout(120_000)
  await ready(page)
  const left = (await snapshot(page)).focused
  const ptyBefore = (await snapshot(page)).ptys[0]
  const browser = await split(page, 'right', 'browser')
  const note = await split(page, 'down', 'markdown')
  await shoot(page, '1-mixed')

  await press(page, `Meta+Control+${ARROW.up}`)
  await expect.poll(async () => (await snapshot(page)).focused).toBe(browser)
  await press(page, `Meta+Control+${ARROW.left}`)
  await expect.poll(async () => (await snapshot(page)).focused).toBe(left)

  const ratio = async (): Promise<number> => {
    const { layout } = await snapshot(page)
    return layout.type === 'split' ? (layout.ratio ?? 0.5) : 0
  }
  await press(page, `Control+Alt+${ARROW.right}`)
  await press(page, `Control+Alt+${ARROW.right}`)
  await expect.poll(ratio).toBeCloseTo(0.6, 5)
  await press(page, 'Meta+Control+Equal')
  await expect.poll(ratio).toBeCloseTo(0.5, 5)

  // Terminal and browser trade places, tabs in order; the terminal keeps the focus.
  await press(page, 'Meta+T')
  await expect
    .poll(async () => (await snapshot(page)).groups.find((group) => group.id === left)?.tabs.length)
    .toBe(2)
  const tabsOf = (from: Snapshot, id: string | null): string[] =>
    from.groups.find((group) => group.id === id)?.tabs ?? []
  const before = await snapshot(page)
  await press(page, `Control+Alt+Shift+${ARROW.right}`)
  await expect
    .poll(async () => {
      const now = await snapshot(page)
      const atLeft = neighborSplit(now.layout, now.focused, 'left')
      const below = neighborSplit(now.layout, now.focused, 'down')
      return [tabsOf(now, atLeft), tabsOf(now, now.focused), below, now.groups.length]
    })
    .toEqual([tabsOf(before, browser), tabsOf(before, left), note, 3])
  await expect.poll(ratio).toBeCloseTo(0.5, 5)
  await shoot(page, '2-swapped')

  // The terminal joins the markdown split, then leaves it for a split of its own.
  await press(page, `Meta+Control+Shift+${ARROW.down}`)
  await expect.poll(async () => tabsOf(await snapshot(page), note).length).toBe(2)
  await shoot(page, '3-two-tabs-in-one-split')
  await press(page, `Meta+Control+Shift+${ARROW.down}`)
  await expect.poll(async () => tabsOf(await snapshot(page), note).length).toBe(1)
  expect((await snapshot(page)).ptys).toContain(ptyBefore)
})

test('turns terminal panes into splits without ending their sessions', async ({
  orcaPage: page
}) => {
  // Starts the whole app, and drives it at a person's pace.
  test.setTimeout(120_000)
  await ready(page)
  await configure(page, { 'splits.terminalPanes': true })
  await press(page, 'Meta+d')
  const panes = (): Promise<Record<string, string>> =>
    page.evaluate(() => {
      const state = window.__store!.getState()
      const tabId = state.activeTabId!
      return state.terminalLayoutsByTabId[tabId]?.ptyIdsByLeafId ?? {}
    })
  await expect.poll(async () => Object.keys(await panes()).length, { timeout: 20_000 }).toBe(2)
  await press(page, 'Meta+Shift+D')
  await expect.poll(async () => Object.keys(await panes()).length, { timeout: 20_000 }).toBe(3)
  const ptys = Object.values(await panes()).toSorted()
  await shoot(page, '4-panes')

  await page.locator('[data-tab-id]').first().click({ button: 'right' })
  await page.getByRole('menuitem', { name: 'Turn Panes into Splits' }).click()
  await expect.poll(async () => (await snapshot(page)).groups.length, { timeout: 20_000 }).toBe(3)
  await expect
    .poll(
      () =>
        page.evaluate(() => {
          const state = window.__store!.getState()
          return (state.tabsByWorktree[state.activeWorktreeId!] ?? [])
            .flatMap((tab) =>
              Object.values(state.terminalLayoutsByTabId[tab.id]?.ptyIdsByLeafId ?? {})
            )
            .toSorted()
        }),
      { timeout: 20_000 }
    )
    .toEqual(ptys)
  await shoot(page, '5-panes-as-splits')
})

test('drops a terminal pane in the middle of another split, with its session', async ({
  orcaPage: page
}) => {
  // Starts the whole app, and drives it at a person's pace.
  test.setTimeout(120_000)
  await ready(page)
  const terminal = (await snapshot(page)).focused
  await configure(page, { 'splits.terminalPanes': true })
  await press(page, 'Meta+Shift+D')
  await expect(page.locator('.pane-drag-handle:visible')).toHaveCount(2, { timeout: 20_000 })
  await configure(page, { 'splits.terminalPanes': false })
  const browser = await split(page, 'right', 'browser')
  const body = (await bodyOf(page, browser).boundingBox())!
  const handle = page.locator('.pane-drag-handle:visible').last()
  await holdAt(page, handle, body.x + body.width / 2, body.y + body.height / 2)
  await expect.poll(() => page.locator('.pane-drop-overlay').boundingBox()).toEqual(body)
  await shoot(page, 'd6-pane-center')
  await page.mouse.up()
  await expect
    .poll(async () => {
      const { groups } = await snapshot(page)
      return groups.map((group) => [group.id, group.tabs.length])
    })
    .toEqual([
      [terminal, 1],
      [browser, 2]
    ])
})

test('layout settings change the open app at once', async ({ orcaPage: page }) => {
  // Starts the whole app, and drives it at a person's pace.
  test.setTimeout(120_000)
  await ready(page)
  await split(page, 'right', 'browser')
  await split(page, 'down', 'markdown')
  const strip = page.locator('.tab-group-canvas [data-tab-group-strip-id]').first()
  const body = page.locator('.tab-group-canvas [data-tab-group-body-id]').first()
  const sides = async (): Promise<string> => {
    const [bar, pane] = [await strip.boundingBox(), await body.boundingBox()]
    if (!bar || !pane) {
      return 'hidden'
    }
    if (bar.width < pane.width) {
      return bar.x < pane.x ? 'left' : 'right'
    }
    return bar.y < pane.y ? 'top' : 'bottom'
  }
  await configure(page, {
    'splits.gap': 12,
    'splits.padding': 12,
    'splits.radius': 12,
    'splits.focusColor': '#5fd7ff',
    'tabBar.shape': 'pill',
    'colors.dark': { '--tab-bar': '#16202c' }
  })
  for (const side of ['top', 'bottom', 'left', 'right', 'hidden'] as const) {
    await configure(page, { 'tabBar.side': side })
    await expect.poll(sides).toBe(side)
    // ast-grep-ignore: test-no-real-time-wait -- only for screenshots
    await page.waitForTimeout(SHOTS ? 600 : 0)
    await shoot(page, `6-bar-${side}`)
  }
  await configure(page, { 'tabBar.side': null })
  await expect.poll(sides).toBe('top')

  await page.evaluate(() => {
    const state = window.__store!.getState()
    state.openSettingsPage()
    state.openSettingsTarget({ pane: 'layout', repoId: null })
  })
  const gap = page.getByRole('spinbutton', { name: 'Gap between splits' })
  await expect(gap).toHaveValue('12')
  await gap.fill('20')
  await gap.press('Enter')
  await expect
    .poll(() =>
      page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--gb-gap'))
    )
    .toBe('20px')
  await shoot(page, '9-settings')
})

test('drags a tab to a split edge with the tab bar on the left', async ({ orcaPage: page }) => {
  // Starts the whole app, and drives it at a person's pace.
  test.setTimeout(120_000)
  await ready(page)
  const terminal = (await snapshot(page)).focused
  const browser = await split(page, 'right', 'browser')
  await press(page, 'Meta+Control+Shift+ArrowLeft')
  await expect.poll(async () => (await snapshot(page)).groups.length).toBe(1)
  await split(page, 'right', 'markdown')
  await configure(page, { 'tabBar.side': 'left' })
  const strip = page.locator(`.tab-group-canvas [data-tab-group-strip-id="${terminal}"]`)
  const tabs = strip.locator('[data-tab-id]')
  await expect(tabs).toHaveCount(2)

  // Within the column: the second tab goes above the first.
  const order = (): Promise<(string | null)[]> =>
    tabs.evaluateAll((all) => all.map((tab) => tab.getAttribute('data-tab-id')))
  const before = await order()
  const top = (await tabs.first().boundingBox())!
  await dragTo(page, tabs.nth(1), top.x + top.width / 2, top.y + 3)
  await expect.poll(order).toEqual(before.toReversed())

  // Out of the column: to the lower edge of the markdown split.
  const note = (await snapshot(page)).groups.find((group) => group.type === 'editor')!.id
  const body = (await page
    .locator(`.tab-group-canvas [data-tab-group-body-id="${note}"]`)
    .boundingBox())!
  await dragTo(page, tabs.first(), body.x + body.width / 2, body.y + body.height - 20)
  await expect
    .poll(async () => {
      const { layout, groups } = await snapshot(page)
      const below = neighborSplit(layout, note, 'down')
      return [groups.length, groups.find((group) => group.id === below)?.type]
    })
    .toEqual([3, 'browser'])
  expect(browser).toBeTruthy()
  await shoot(page, '7-dragged')
})

type Box = { x: number; y: number; width: number; height: number }

/** Picks a tab up and leaves it held at a point. */
async function holdAt(page: Page, from: Locator, x: number, y: number): Promise<void> {
  const box = (await from.boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width / 2 + 12, box.y + box.height / 2 + 12, { steps: 4 })
  await page.mouse.move(x, y, { steps: 8 })
}

const highlight = (page: Page): Locator => page.locator('.tab-drop-overlay[data-visible]')

/** Runs `act` and returns the left edges and widths an element had on each frame of the next 400 ms. */
async function framesOf(
  page: Page,
  selector: string,
  act: () => Promise<void>
): Promise<{ left: number; width: number }[]> {
  const frames = page.evaluate(
    (css) =>
      new Promise<{ left: number; width: number }[]>((resolve) => {
        const seen: { left: number; width: number }[] = []
        const until = performance.now() + 700
        const look = (): void => {
          const rect = document.querySelector(css)?.getBoundingClientRect()
          if (rect) {
            seen.push({ left: Math.round(rect.left), width: Math.round(rect.width) })
          }
          if (performance.now() < until) {
            requestAnimationFrame(look)
          } else {
            resolve(seen)
          }
        }
        look()
      }),
    selector
  )
  await act()
  return frames
}

const distinct = (values: number[]): number => new Set(values).size

const workspaceBox = async (page: Page): Promise<Box> =>
  (await page.locator('.tab-group-canvas [data-split-tree]').boundingBox())!

const bodyOf = (page: Page, groupId: string): Locator =>
  page.locator(`.tab-group-canvas [data-tab-group-body-id="${groupId}"]`)

const tabOf = (page: Page, groupId: string): Locator =>
  page.locator(`.tab-group-canvas [data-tab-group-strip-id="${groupId}"] [data-tab-id]`).first()

const isSettled = async (page: Page): Promise<boolean> =>
  (await page.locator('[data-gb-move], [data-gb-held], [data-gb-moving]').count()) === 0

test('glides the highlight, and gives a tab held at an outer edge that whole side', async ({
  orcaPage: page
}) => {
  // Starts the whole app, and drives it at a person's pace.
  test.setTimeout(180_000)
  await ready(page)
  const terminal = (await snapshot(page)).focused
  const pty = (await snapshot(page)).ptys[0]
  const browser = await split(page, 'right', 'browser')
  const note = await split(page, 'down', 'markdown')
  const area = await workspaceBox(page)

  // The middle of a split lights up whole; from there the box glides to the half under the pointer.
  const body = (await bodyOf(page, terminal).boundingBox())!
  await holdAt(page, tabOf(page, note), body.x + body.width / 2, body.y + body.height / 2)
  await expect.poll(() => highlight(page).boundingBox()).toEqual(body)
  await shoot(page, 'd1-center')
  const glide = await framesOf(page, '.tab-drop-overlay', async () => {
    await page.mouse.move(body.x + 60, body.y + body.height / 2)
  })
  expect(distinct(glide.map((frame) => frame.width))).toBeGreaterThan(2)
  expect(glide.at(-1)!.width).toBe(Math.round(body.width / 2))

  // At the outer edge it first means this split, and after a moment the whole side.
  for (const [side, x, y] of [
    ['left', area.x + 2, area.y + area.height / 2],
    ['down', area.x + area.width / 2, area.y + area.height - 2],
    ['up', area.x + area.width / 2 + 120, area.y + 2],
    ['right', area.x + area.width - 2, area.y + area.height / 4]
  ] as const) {
    await page.mouse.move(x, y, { steps: 6 })
    // ast-grep-ignore: test-no-real-time-wait -- holding still for a while is the gesture under test
    await page.waitForTimeout(700)
    const box = (await highlight(page).boundingBox())!
    const sideways = side === 'left' || side === 'right'
    expect([side, Math.round(box.width), Math.round(box.height)]).toEqual([
      side,
      Math.round(sideways ? area.width * 0.33 : area.width),
      Math.round(sideways ? area.height : area.height * 0.33)
    ])
    await shoot(page, `d2-edge-${side}`)
  }

  // Dropped there: a full-height column beside everything else, and the others slide instead of jumping.
  const slide = await framesOf(page, `[data-tab-group-body-id="${browser}"]`, () => page.mouse.up())
  await expect
    .poll(async () => {
      const { layout } = await snapshot(page)
      return layout.type === 'split'
        ? [layout.direction, layout.ratio, layout.second.type === 'leaf' && layout.second.groupId]
        : null
    })
    .toEqual(['horizontal', 0.6699999999999999, note])
  // A jump shows two places; how many more depends on how busy the machine is.
  expect(distinct(slide.map((frame) => frame.left))).toBeGreaterThan(2)
  await expect.poll(() => isSettled(page)).toBe(true)
  const column = (await bodyOf(page, note).boundingBox())!
  expect(column.y + column.height).toBeCloseTo(area.y + area.height, 0)
  expect((await snapshot(page)).ptys).toContain(pty)
  await shoot(page, 'd3-dropped')
})

test('previews the new layout while dragging, without resizing a terminal, and puts it back', async ({
  orcaPage: page
}) => {
  // Starts the whole app, and drives it at a person's pace.
  test.setTimeout(180_000)
  await ready(page)
  await configure(page, { 'drag.animation': 'live' })
  const terminal = (await snapshot(page)).focused
  const browser = await split(page, 'right', 'browser')
  const note = await split(page, 'down', 'markdown')
  const area = await workspaceBox(page)
  const atRest = (await bodyOf(page, terminal).boundingBox())!
  await page.evaluate(() => {
    const counter = { resizes: -1 }
    Object.assign(window, { __terminalResizes: counter })
    new ResizeObserver(() => counter.resizes++).observe(document.querySelector('.xterm-screen')!)
  })
  const resizes = (): Promise<number> =>
    page.evaluate(() => Reflect.get(window, '__terminalResizes').resizes)

  await holdAt(page, tabOf(page, note), area.x + 2, area.y + area.height / 2)
  // ast-grep-ignore: test-no-real-time-wait -- holding still for a while is the gesture under test
  await page.waitForTimeout(900)
  await shoot(page, 'd4-live-left')
  const moved = (await bodyOf(page, terminal).boundingBox())!
  expect(moved.x).toBeGreaterThan(area.x + area.width * 0.3)
  // The live terminal sits exactly on the split it belongs to.
  const live = (await page.locator('[data-terminal-overlay-tab-id]:visible').first().boundingBox())!
  for (const side of ['x', 'y', 'width', 'height'] as const) {
    expect(Math.abs(live[side] - moved[side])).toBeLessThan(1)
  }
  expect(await resizes()).toBe(0)

  await page.keyboard.press('Escape')
  await page.mouse.up()
  await expect.poll(() => isSettled(page)).toBe(true)
  expect(await bodyOf(page, terminal).boundingBox()).toEqual(atRest)
  expect(await resizes()).toBe(0)

  // Dropping keeps what the preview showed.
  await holdAt(page, tabOf(page, note), area.x + 2, area.y + area.height / 2)
  // ast-grep-ignore: test-no-real-time-wait -- holding still for a while is the gesture under test
  await page.waitForTimeout(900)
  const promised = (await page.locator(`[data-previewed-split="${browser}"]`).boundingBox())!
  await page.mouse.up()
  await expect
    .poll(async () => {
      const { layout } = await snapshot(page)
      return layout.type === 'split' && layout.first.type === 'leaf' && layout.first.groupId
    })
    .toBe(note)
  await expect.poll(() => isSettled(page)).toBe(true)
  const kept = (await bodyOf(page, browser).locator('..').boundingBox())!
  for (const side of ['x', 'y', 'width', 'height'] as const) {
    expect(Math.abs(kept[side] - promised[side])).toBeLessThan(1)
  }
  await shoot(page, 'd5-live-dropped')
})

test('keeps mixed splits and their sizes after a restart', async (// oxlint-disable-next-line no-empty-pattern -- Owns its app launches through a restart session.
{}, testInfo) => {
  // Starts the whole app, and drives it at a person's pace.
  test.setTimeout(240_000)
  const repoPath = createSeededTestRepo({ publishPath: false })
  const session = createRestartSession(testInfo)
  let app: Awaited<ReturnType<typeof session.launch>>['app'] | undefined
  const shape = async (page: Page): Promise<unknown> => {
    const { layout, groups } = await snapshot(page)
    const visit = (node: TabGroupLayoutNode): unknown =>
      node.type === 'leaf'
        ? groups.find((group) => group.id === node.groupId)?.type
        : [
            node.direction,
            Math.round((node.ratio ?? 0.5) * 100),
            visit(node.first),
            visit(node.second)
          ]
    return visit(layout)
  }
  const expected = ['horizontal', 60, 'terminal', ['vertical', 50, 'browser', 'editor']]
  try {
    const first = await session.launch()
    app = first.app
    await waitForSessionReady(first.page)
    await attachRepoAndOpenTerminal(first.page, repoPath)
    await ready(first.page)
    await split(first.page, 'right', 'browser')
    await split(first.page, 'down', 'markdown')
    await configure(first.page, { 'splits.gap': 10, 'tabBar.side': 'bottom' })
    await press(first.page, 'Control+Alt+ArrowRight')
    await press(first.page, 'Control+Alt+ArrowRight')
    await expect.poll(() => shape(first.page)).toEqual(expected)
    // ast-grep-ignore: test-no-real-time-wait -- the layout is saved on a delay with nothing to watch
    await first.page.waitForTimeout(1500)
    await session.close(app)
    app = undefined

    const second = await session.launch()
    app = second.app
    await waitForSessionReady(second.page)
    await waitForActiveWorktree(second.page)
    await expect.poll(() => shape(second.page), { timeout: 30_000 }).toEqual(expected)
    await expect(second.page.locator('html')).toHaveAttribute('data-gb-tabbar-side', 'bottom')
    await expect(second.page.locator('.tab-group-canvas [data-tab-id]:visible')).toHaveCount(3, {
      timeout: 30_000
    })
    await expect(second.page.locator('.xterm-screen:visible')).toHaveCount(1, { timeout: 30_000 })
    await expect(second.page.locator('[contenteditable="true"]:visible')).toHaveCount(1, {
      timeout: 30_000
    })
    await shoot(second.page, '8-after-restart')
  } finally {
    if (app) {
      await session.close(app)
    }
    await session.dispose()
    await cleanupTestRepository(repoPath)
  }
})
