// The ring around a split whose agent finished or needs the person, and how it goes away.
import { mkdirSync } from 'node:fs'
import path from 'node:path'
import type { Page } from '@stablyai/playwright-test'
import { expect } from '@stablyai/playwright-test'
import { test } from '../desktop/electron-fixtures/orca-app'
import { waitForActiveWorktree, waitForSessionReady } from '../desktop/renderer-probes/store'
import { waitForActivePaneHookDescriptor } from '../terminal/input/terminal-active-pane'
import { waitForActiveTerminalManager } from '../terminal/layout/terminal-pane-operations'

test.skip(process.platform !== 'darwin', 'GlideBox binds its split shortcuts on macOS only')

const SHOTS = process.env.GLIDEBOX_SHOTS

async function shoot(page: Page, name: string): Promise<void> {
  if (SHOTS) {
    mkdirSync(SHOTS, { recursive: true })
    // ast-grep-ignore: test-no-real-time-wait -- only for screenshots
    await page.waitForTimeout(400)
    await page.screenshot({ path: path.join(SHOTS, `${name}.png`), scale: 'css' })
  }
}

const configure = (page: Page, changes: Record<string, unknown>): Promise<unknown> =>
  page.evaluate((patch) => window.api.glidebox!.patch(patch), changes)

const focusedSplit = (page: Page): Promise<string> =>
  page.evaluate(() => {
    const state = window.__store!.getState()
    return state.activeGroupIdByWorktree[state.activeWorktreeId!]!
  })

type Pane = Awaited<ReturnType<typeof waitForActivePaneHookDescriptor>>

const report = (page: Page, pane: Pane, state: 'working' | 'blocked' | 'done'): Promise<void> =>
  page.evaluate(
    ({ paneKey, worktreeId, state }) =>
      window
        .__store!.getState()
        .setAgentStatus(
          paneKey,
          { state, agentType: 'claude', prompt: 'x' },
          undefined,
          undefined,
          {
            worktreeId
          }
        ),
    { ...pane, state }
  )

/** Every lit ring, as "split:need". */
const rings = (page: Page): Promise<string[]> =>
  page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('.tab-group-canvas [data-agent-need][data-lit]')]
      .filter((ring) => getComputedStyle(ring).display !== 'none')
      .map((ring) => {
        const split = ring.parentElement!.querySelector<HTMLElement>('[data-tab-group-body-id]')!
        return `${split.dataset.tabGroupBodyId}:${ring.dataset.agentNeed}`
      })
  )

test('rings the split whose agent finished or needs input, until you go there', async ({
  orcaPage: page
}) => {
  // Starts the whole app, and drives it at a person's pace.
  test.setTimeout(120_000)
  await waitForSessionReady(page)
  await waitForActiveWorktree(page)
  await waitForActiveTerminalManager(page)
  const left = await focusedSplit(page)
  const leftAgent = await waitForActivePaneHookDescriptor(page)
  await configure(page, { 'open.newSplit': 'terminal' })
  await page.keyboard.press('Meta+d')
  await expect.poll(() => focusedSplit(page)).not.toBe(left)
  const right = await focusedSplit(page)
  await expect
    .poll(async () => (await waitForActivePaneHookDescriptor(page)).paneKey)
    .not.toBe(leftAgent.paneKey)

  // The person is on the right; the agent on the left works, then finishes.
  await report(page, leftAgent, 'working')
  expect(await rings(page)).toEqual([])
  await report(page, leftAgent, 'done')
  await expect.poll(() => rings(page)).toEqual([`${left}:done`])
  // It covers the whole split, above the terminal.
  const covered = await page.evaluate((id) => {
    const body = document.querySelector(`[data-tab-group-body-id="${id}"]`)!
    const ring = body.parentElement!.querySelector('[data-agent-need][data-lit]')!
    const same = (['left', 'top', 'width', 'height'] as const).every(
      (side) =>
        ring.getBoundingClientRect()[side] === body.parentElement!.getBoundingClientRect()[side]
    )
    return { same, takesClicks: getComputedStyle(ring).pointerEvents }
  }, left)
  expect(covered).toEqual({ same: true, takesClicks: 'none' })
  await shoot(page, 'r1-finished')

  // Moving on to another request replaces it, and a same-state update changes nothing.
  await report(page, leftAgent, 'working')
  await expect.poll(() => rings(page)).toEqual([])
  await report(page, leftAgent, 'blocked')
  await expect.poll(() => rings(page)).toEqual([`${left}:input`])
  await shoot(page, 'r2-needs-input')

  await configure(page, {
    'attention.width': 8,
    'attention.opacity': 60,
    'attention.inputColor': '#ff2d95',
    'attention.fillColor': '#7c3aed',
    'attention.glow': 60,
    'attention.fill': 25,
    'attention.pulse': 'fill',
    'attention.pulseSpeed': 1.5
  })
  const look = (): Promise<string[]> =>
    page.evaluate(() => {
      const ring = document.querySelector('.tab-group-canvas [data-agent-need][data-lit]')!
      const border = getComputedStyle(ring, '::before')
      const fill = getComputedStyle(ring, '::after')
      return [
        border.borderTopWidth,
        border.borderTopColor,
        border.opacity,
        border.animationName,
        fill.backgroundColor,
        fill.animationName,
        fill.animationDuration
      ]
    })
  await expect
    .poll(look)
    .toEqual([
      '8px',
      'rgb(255, 45, 149)',
      '0.6',
      'none',
      'rgb(124, 58, 237)',
      'gb-attention-pulse',
      '1.5s'
    ])
  await shoot(page, 'r3-custom')

  await configure(page, { 'attention.show': 'done' })
  await expect.poll(() => rings(page)).toEqual([])
  await configure(page, { 'attention.show': null })
  await expect.poll(() => rings(page)).toEqual([`${left}:input`])

  // Going there is what clears it, and it stays cleared after leaving again.
  await page.keyboard.press('Meta+Control+ArrowLeft')
  await expect.poll(() => focusedSplit(page)).toBe(left)
  await expect.poll(() => rings(page)).toEqual([])
  await page.keyboard.press('Meta+Control+ArrowRight')
  await expect.poll(() => focusedSplit(page)).toBe(right)
  expect(await rings(page)).toEqual([])

  await page.evaluate(() => {
    const state = window.__store!.getState()
    state.openSettingsPage()
    state.openSettingsTarget({ pane: 'layout', repoId: null })
  })
  const width = page.getByRole('spinbutton', { name: 'Border thickness' }).last()
  await expect(width).toHaveValue('8')
  await width.scrollIntoViewIfNeeded()
  await shoot(page, 'r4-settings')
})

/** Every lit tab, as "tab:need". */
const litTabs = (page: Page): Promise<string[]> =>
  page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('.tab-group-canvas [data-tab-need]')].map(
      (slot) => `${slot.dataset.tabStripSlot}:${slot.dataset.tabNeed}`
    )
  )

test('lights only the tab of an agent behind another tab', async ({ orcaPage: page }) => {
  // Starts the whole app, and drives it at a person's pace.
  test.setTimeout(120_000)
  await waitForSessionReady(page)
  await waitForActiveWorktree(page)
  await waitForActiveTerminalManager(page)
  const split = await focusedSplit(page)
  const behind = await waitForActivePaneHookDescriptor(page)
  const tabOf = (pane: Pane): string => pane.paneKey.split(':')[0]!
  await page.keyboard.press('Meta+t')
  await expect
    .poll(async () => (await waitForActivePaneHookDescriptor(page)).paneKey)
    .not.toBe(behind.paneKey)
  const front = await waitForActivePaneHookDescriptor(page)

  await report(page, behind, 'working')
  await report(page, behind, 'blocked')
  await expect.poll(() => litTabs(page)).toEqual([`${tabOf(behind)}:input`])
  expect(await rings(page)).toEqual([])
  await shoot(page, 't1-tab-needs-input')

  // Typing in the tab in front says nothing about the one behind it.
  await page.keyboard.press('a')
  expect(await litTabs(page)).toEqual([`${tabOf(behind)}:input`])

  await configure(page, { 'attention.show': 'done' })
  await expect.poll(() => litTabs(page)).toEqual([])
  await configure(page, { 'attention.show': null })

  // Without a tab bar there is no tab to light.
  await configure(page, { 'tabBar.side': 'hidden' })
  await expect.poll(() => rings(page)).toEqual([`${split}:input`])
  await configure(page, { 'tabBar.side': null })
  await expect.poll(() => rings(page)).toEqual([])

  await report(page, behind, 'working')
  await report(page, behind, 'done')
  await expect.poll(() => litTabs(page)).toEqual([`${tabOf(behind)}:done`])
  await shoot(page, 't2-tab-finished')

  // Going to the tab clears it for good.
  await page.locator(`[data-tab-id="${tabOf(behind)}"]`).click()
  await expect.poll(() => litTabs(page)).toEqual([])
  expect(await rings(page)).toEqual([])
  await page.locator(`[data-tab-id="${tabOf(front)}"]`).click()
  expect(await litTabs(page)).toEqual([])

  // Seen from another split: the tab on screen rings its split, the one behind lights its tab.
  await configure(page, { 'open.newSplit': 'terminal' })
  await page.keyboard.press('Meta+d')
  await expect.poll(() => focusedSplit(page)).not.toBe(split)
  await report(page, front, 'working')
  await report(page, front, 'blocked')
  await report(page, behind, 'working')
  await report(page, behind, 'blocked')
  await expect.poll(() => rings(page)).toEqual([`${split}:input`])
  expect(await litTabs(page)).toEqual([`${tabOf(behind)}:input`])
  await shoot(page, 't3-both')
  await page.keyboard.press('Meta+Control+ArrowLeft')
  await expect.poll(() => rings(page)).toEqual([])
  expect(await litTabs(page)).toEqual([`${tabOf(behind)}:input`])
})
