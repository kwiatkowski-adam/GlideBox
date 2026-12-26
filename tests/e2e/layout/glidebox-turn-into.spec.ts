// "Turn into": any tab becomes one of another type in the same place of the same split, by shortcut or menu.
import { mkdirSync } from 'node:fs'
import path from 'node:path'
import type { Page } from '@stablyai/playwright-test'
import { expect } from '@stablyai/playwright-test'
import { test } from '../desktop/electron-fixtures/orca-app'
import { waitForActiveWorktree, waitForSessionReady } from '../desktop/renderer-probes/store'
import { getTerminalContent } from '../terminal/layout/terminal-pane-identity'
import { waitForActiveTerminalManager } from '../terminal/layout/terminal-pane-operations'

test.skip(process.platform !== 'darwin', 'GlideBox binds its split shortcuts on macOS only')

const SHOTS = process.env.GLIDEBOX_SHOTS
const KEYS = 'Meta+Control+T'

async function shoot(page: Page, name: string): Promise<void> {
  if (SHOTS) {
    mkdirSync(SHOTS, { recursive: true })
    // ast-grep-ignore: test-no-real-time-wait -- only for pictures a person looks at
    await page.waitForTimeout(500)
    await page.screenshot({ path: path.join(SHOTS, `${name}.png`), scale: 'css' })
  }
}

/** Each split's tab types, the shown one marked, and which split has the focus. */
const splits = (page: Page) =>
  page.evaluate(() => {
    const state = window.__store!.getState()
    const id = state.activeWorktreeId!
    const tabs = state.unifiedTabsByWorktree[id] ?? []
    const shells = new Map(
      (state.tabsByWorktree[id] ?? []).map((tab) => [tab.id, tab.shellOverride ?? ''])
    )
    const typeOf = (tabId: string): string => {
      const tab = tabs.find((one) => one.id === tabId)
      const own = /^glidebox-(files|git)/.exec((tab && shells.get(tab.entityId)) ?? '')
      return own?.[1] ?? tab?.contentType ?? 'gone'
    }
    return {
      focused: state.activeGroupIdByWorktree[id]!,
      groups: (state.groupsByWorktree[id] ?? []).map((group) => ({
        id: group.id,
        tabs: group.tabOrder.map((tab) => typeOf(tab) + (tab === group.activeTabId ? '*' : ''))
      }))
    }
  })

/** At a person's pace: a tab that just opened still takes the keyboard for about 0.1 s. */
async function press(page: Page, keys: string): Promise<void> {
  // ast-grep-ignore: test-no-real-time-wait -- the pause is the point: a person does not type at once
  await page.waitForTimeout(300)
  await page.keyboard.press(keys)
}

test('turns a split into every type and back', async ({ orcaPage: page }) => {
  // Starts the whole app, and drives it at a person's pace.
  test.setTimeout(180_000)
  await waitForSessionReady(page)
  await waitForActiveWorktree(page)
  await waitForActiveTerminalManager(page)
  await expect.poll(() => getTerminalContent(page), { timeout: 20_000 }).toContain('%')
  const picker = page.getByRole('dialog', { name: 'Turn split into' })
  const left = (await splits(page)).focused
  const tabsIn = async (id: string): Promise<string[] | undefined> =>
    (await splits(page)).groups.find((group) => group.id === id)?.tabs
  const tabOf = (id: string) => page.locator(`[data-tab-group-strip-id="${id}"] [data-tab-id]`)

  // A second split, so the picker has to find the middle of the right one.
  await press(page, 'Meta+d')
  await expect.poll(async () => (await splits(page)).groups.length).toBe(2)
  const right = (await splits(page)).groups.find(({ id }) => id !== left)!.id
  await expect.poll(async () => (await splits(page)).focused).toBe(right)
  await expect.poll(() => getTerminalContent(page), { timeout: 20_000 }).toContain('%')

  await press(page, KEYS)
  await expect(picker.getByRole('combobox')).toBeFocused()
  const [box, body] = await Promise.all([
    picker.boundingBox(),
    page.locator(`[data-tab-group-body-id="${right}"]`).boundingBox()
  ])
  expect(Math.abs(box!.x + box!.width / 2 - (body!.x + body!.width / 2))).toBeLessThan(2)
  expect(Math.abs(box!.y + box!.height / 2 - (body!.y + body!.height / 2))).toBeLessThan(2)
  await expect(picker.getByRole('option', { name: 'Terminal' })).toBeDisabled()
  const card = (await picker.boundingBox())!
  const last = (await picker.getByRole('option').last().boundingBox())!
  expect(last.y + last.height).toBeLessThanOrEqual(card.y + card.height)
  await shoot(page, 'u1-picker')
  // Escape changes nothing and gives the keyboard back to the terminal.
  await page.keyboard.press('Escape')
  await expect(picker).toBeHidden()
  await press(page, 'x')
  await expect.poll(() => getTerminalContent(page)).toMatch(/% x/)
  await page.keyboard.press('Backspace')

  // The file browser starts where the terminal was.
  await page.keyboard.type('mkdir -p turned && cd turned')
  await page.keyboard.press('Enter')
  await press(page, KEYS)
  await page.keyboard.type('file b')
  await page.keyboard.press('Enter')
  await expect.poll(() => tabsIn(right)).toEqual(['files*'])
  const browser = page.locator('[data-glidebox-file-browser]').filter({ visible: true })
  await expect(browser.getByRole('button', { name: 'turned', exact: true })).toBeVisible()
  await expect(browser.getByRole('listbox')).toBeFocused()
  await shoot(page, 'u2-files')

  // And the terminal where the file browser was.
  await press(page, KEYS)
  await page.keyboard.press('1')
  await expect.poll(() => tabsIn(right)).toEqual(['terminal*'])
  await expect.poll(() => getTerminalContent(page), { timeout: 20_000 }).toContain('%')
  await press(page, 'Space')
  await page.keyboard.type('echo "at:${PWD##*/}:"')
  await page.keyboard.press('Enter')
  await expect.poll(() => getTerminalContent(page)).toContain('at:turned:')

  await press(page, KEYS)
  await page.keyboard.press('3')
  await expect.poll(() => tabsIn(right)).toEqual(['browser*'])
  // Over a web page, too.
  await press(page, KEYS)
  await expect(picker).toBeVisible()
  await shoot(page, 'u3-over-page')
  await page.keyboard.press('5')
  await expect.poll(() => tabsIn(right)).toEqual(['git*'])
  await press(page, KEYS)
  await page.keyboard.press('6')
  await expect(page.getByText('The Brain is off.')).toBeVisible()
  await press(page, KEYS)
  await page.keyboard.press('7')
  await expect.poll(() => tabsIn(right)).toEqual(['editor*'])
  await press(page, KEYS)
  await page.keyboard.press('4')
  await expect.poll(() => tabsIn(right)).toEqual(['files*'])

  // From the right-click menu of one of several tabs: it keeps its place in the row.
  await press(page, 'Meta+T')
  await expect.poll(() => tabsIn(right)).toEqual(['files', 'terminal*'])
  await expect.poll(() => getTerminalContent(page), { timeout: 20_000 }).toContain('%')
  await tabOf(right).first().click({ button: 'right' })
  await page.getByRole('menuitem', { name: 'Turn Into' }).hover()
  await expect(page.getByRole('menuitem', { name: 'Browser', exact: true })).toBeVisible()
  await expect(page.getByRole('menuitem', { name: 'File browser', exact: true })).toHaveCount(0)
  await shoot(page, 'u4-menu')
  await page.getByRole('menuitem', { name: 'Browser', exact: true }).click()
  await expect.poll(() => tabsIn(right)).toEqual(['browser*', 'terminal'])
  expect(await tabsIn(left)).toEqual(['terminal*'])

  // A terminal with something running asks first; saying no changes nothing.
  await tabOf(right).nth(1).click()
  await press(page, 'Space')
  await page.keyboard.type('sleep 300')
  await page.keyboard.press('Enter')
  await press(page, KEYS)
  await page.keyboard.press('4')
  const ask = page.getByRole('dialog').or(page.getByRole('alertdialog'))
  await expect(ask).toBeVisible()
  await shoot(page, 'u5-asks')
  await page.keyboard.press('Escape')
  await expect(ask).toBeHidden()
  expect(await tabsIn(right)).toEqual(['browser', 'terminal*'])
})
