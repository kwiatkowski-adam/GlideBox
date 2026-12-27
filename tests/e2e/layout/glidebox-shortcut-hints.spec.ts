// Resting on a button or tab shows its shortcuts; a click, a key or leaving takes them away.
import { mkdirSync } from 'node:fs'
import path from 'node:path'
import type { Page } from '@stablyai/playwright-test'
import { expect } from '@stablyai/playwright-test'
import { test } from '../desktop/electron-fixtures/orca-app'
import { waitForActiveWorktree, waitForSessionReady } from '../desktop/renderer-probes/store'
import { waitForActiveTerminalManager } from '../terminal/layout/terminal-pane-operations'

test.skip(process.platform !== 'darwin', 'GlideBox binds its split shortcuts on macOS only')

const SHOTS = process.env.GLIDEBOX_SHOTS

async function shoot(page: Page, name: string): Promise<void> {
  if (SHOTS) {
    mkdirSync(SHOTS, { recursive: true })
    // ast-grep-ignore: test-no-real-time-wait -- only for screenshots
    await page.waitForTimeout(300)
    await page.screenshot({ path: path.join(SHOTS, `${name}.png`), scale: 'css' })
  }
}

const focusedSplit = (page: Page): Promise<string> =>
  page.evaluate(() => {
    const state = window.__store!.getState()
    return state.activeGroupIdByWorktree[state.activeWorktreeId!]!
  })

test('shows the shortcuts of what the pointer rests on', async ({ orcaPage: page }) => {
  // Starts the whole app, and drives it at a person's pace.
  test.setTimeout(120_000)
  await waitForSessionReady(page)
  await waitForActiveWorktree(page)
  await waitForActiveTerminalManager(page)
  const card = page.locator('[data-shortcut-hints]')
  const row = (label: string, keys: string) =>
    expect(card.locator('> div', { hasText: label })).toHaveText(`${label}${keys}`)
  const tabs = page.locator('.tab-group-canvas [data-tab-id]')
  const away = (): Promise<void> => page.mouse.move(600, 500)

  const first = await focusedSplit(page)
  const before = await tabs.count()
  await page.keyboard.press('Meta+t')
  await expect(tabs).toHaveCount(before + 1)

  await tabs.first().hover()
  await expect(card).toBeVisible()
  await row('Go to this tab', '⌃1')
  await shoot(page, 'h1-tab')
  await away()
  await expect(card).toHaveCount(0)

  await tabs.last().hover()
  await row('Close active tab', '⌘W')
  await page.keyboard.press('Shift')
  await expect(card).toBeVisible()

  // A click ends it for as long as the pointer stays.
  const plus = page.locator('[data-contextual-tour-target="tab-create-menu"]').first()
  await away()
  await plus.hover()
  await row('New terminal tab', '⌘T')
  await shoot(page, 'h2-new-tab')
  await page.mouse.down()
  await expect(card).toHaveCount(0)
  await page.mouse.up()
  await page.keyboard.press('Escape')
  await away()
  await expect(plus).toHaveAttribute('title', 'New tab')

  await page.locator('[data-pane-actions-menu-trigger]').first().hover()
  await row('Split right', '⌘D')
  await shoot(page, 'h3-pane-actions')
  await away()

  await page.locator('[data-worktree-row-key]').last().hover()
  await expect(card).toBeVisible()
  await shoot(page, 'h4-workspace')
  await away()

  // From another split, the way there comes first.
  await page.evaluate(() => window.api.glidebox!.patch({ 'open.newSplit': 'terminal' }))
  await page.keyboard.press('Meta+d')
  await expect.poll(() => focusedSplit(page)).not.toBe(first)
  await tabs.first().hover()
  await row('Go to this split', '⌘⌃←')
  await row('Go to this tab', '⌃1')
  await shoot(page, 'h5-other-split')
  await away()

  // Every system names its own keys.
  for (const system of ['Windows NT 10.0', 'X11; Linux x86_64']) {
    await page.evaluate((name) => {
      Object.defineProperty(navigator, 'userAgent', {
        value: `Mozilla/5.0 (${name})`,
        configurable: true
      })
    }, system)
    await plus.hover()
    await row('New terminal tab', 'Ctrl+T')
    await row('New browser tab', 'Ctrl+Shift+B')
    await shoot(page, `h6-${system.slice(0, 3)}`)
    await away()
    await tabs.first().hover()
    await row('Go to this tab', 'Alt+1')
    await away()
  }

  await page.evaluate(() => window.api.glidebox!.patch({ 'hints.show': false }))
  await tabs.first().hover()
  // ast-grep-ignore: test-no-real-time-wait -- nothing may appear, so there is nothing to wait for
  await page.waitForTimeout(1600)
  await expect(card).toHaveCount(0)
})
