// The file browser tab: its three views, keys, mouse, file operations, live preview and menu, and files opening
// in their own split.
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync
} from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import type { Locator, Page } from '@stablyai/playwright-test'
import { expect } from '@stablyai/playwright-test'
import { test } from '../desktop/electron-fixtures/orca-app'
import { waitForActiveWorktree, waitForSessionReady } from '../desktop/renderer-probes/store'
import { waitForActivePaneHookDescriptor } from '../terminal/input/terminal-active-pane'
import { getTerminalContent } from '../terminal/layout/terminal-pane-identity'
import { getTerminalContentForPtyId } from '../terminal/lifecycle/terminal-pty-readiness'
import { waitForActiveTerminalManager } from '../terminal/layout/terminal-pane-operations'
import { neighborSplit } from '../../../src/shared/glidebox/split-layout'

test.skip(
  process.platform !== 'darwin',
  'The file browser uses macOS places, previews and the Trash'
)

const SHOTS = process.env.GLIDEBOX_SHOTS
const PNG =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='

async function shoot(page: Page, name: string): Promise<void> {
  if (SHOTS) {
    mkdirSync(SHOTS, { recursive: true })
    // ast-grep-ignore: test-no-real-time-wait -- only for pictures a person looks at
    await page.waitForTimeout(400)
    await page.screenshot({ path: path.join(SHOTS, `${name}.png`), scale: 'css' })
  }
}

const layout = (page: Page) =>
  page.evaluate(() => {
    const state = window.__store!.getState()
    const id = state.activeWorktreeId!
    const tabs = state.unifiedTabsByWorktree[id] ?? []
    return {
      tree: state.layoutByWorktree[id]!,
      focused: state.activeGroupIdByWorktree[id]!,
      groups: (state.groupsByWorktree[id] ?? []).map((group) => {
        const active = tabs.find((tab) => tab.id === group.activeTabId)
        return { id: group.id, type: active?.contentType, label: active?.label }
      })
    }
  })

const SAMPLES = process.env.GLIDEBOX_SAMPLES

function sampleFolder(): string {
  const folder = realpathSync(mkdtempSync(path.join(tmpdir(), 'glidebox files ')))
  mkdirSync(path.join(folder, 'a-folder'))
  writeFileSync(path.join(folder, 'a-folder', 'inner.txt'), 'inside')
  writeFileSync(path.join(folder, 'b.ts'), "export const answer = 'forty-two'\n")
  writeFileSync(path.join(folder, 'c.md'), '# Heading from c\n\nText.')
  writeFileSync(path.join(folder, 'd.png'), Buffer.from(PNG, 'base64'))
  writeFileSync(path.join(folder, 'e.zip'), Buffer.from([0x50, 0x4b, 3, 4, 0, 0, 0, 0, 0, 1]))
  return folder
}

const configure = (page: Page, changes: Record<string, unknown>): Promise<unknown> =>
  page.evaluate((patch) => window.api.glidebox!.patch(patch), changes)

/** Opens a file browser on a folder, the way the app does when it is asked to show one. */
async function openBrowser(page: Page, folder: string): Promise<Locator> {
  await page.getByRole('button', { name: 'New tab', exact: true }).first().click()
  await page
    .getByRole('button', { name: 'New File Browser' })
    .or(page.getByRole('menuitem', { name: 'New File Browser' }))
    .first()
    .click()
  const browser = page.locator('[data-glidebox-file-browser]').filter({ visible: true })
  await expect(browser.getByRole('listbox')).toBeFocused()
  await goTo(page, browser, folder)
  return browser
}

/** Pins a folder and clicks it in the places column. */
async function goTo(page: Page, browser: Locator, folder: string): Promise<void> {
  await configure(page, { 'files.pinned': folder })
  await browser.locator(`.gbf-places [data-path="${folder}"]`).click()
  await expect(
    browser.getByRole('button', { name: path.basename(folder), exact: true }).first()
  ).toBeVisible()
}

const fileBrowserTabs = (page: Page): Promise<{ id: string; ptys: number }[]> =>
  page.evaluate(() => {
    const state = window.__store!.getState()
    return (state.tabsByWorktree[state.activeWorktreeId!] ?? [])
      .filter((tab) => tab.shellOverride?.startsWith('glidebox-files'))
      .map(({ id }) => ({ id, ptys: state.ptyIdsByTabId[id]?.length ?? 0 }))
  })

test('browses, previews, opens files in their own split and offers the menu', async ({
  orcaPage: page,
  electronApp
}) => {
  // Starts the whole app, and drives it at a person's pace.
  test.setTimeout(120_000)
  const folder = sampleFolder()
  const programs = mkdtempSync(path.join(tmpdir(), 'glidebox-programs-'))
  writeFileSync(
    path.join(programs, 'claude'),
    `#!${process.execPath}\nprocess.title = 'claude'\nconsole.log('READY')\nprocess.stdin.resume()\n`,
    { mode: 0o755 }
  )
  const preview = page.locator('[data-glidebox-file-preview]')
  const shows = (name: string) =>
    expect(preview).toHaveAttribute('data-glidebox-file-preview', path.join(folder, name), {
      timeout: 10_000
    })
  const menu = page.locator('[data-glidebox-file-menu]')
  try {
    // The real one would open a Finder window in front of whoever runs the tests.
    await electronApp.evaluate(({ shell }) => {
      const seen: string[] = []
      shell.showItemInFolder = (item) => {
        seen.push(item)
        process.env.GLIDEBOX_TEST_REVEALED = JSON.stringify(seen)
      }
    })
    await waitForSessionReady(page)
    await waitForActiveWorktree(page)
    await waitForActiveTerminalManager(page)
    const agent = await waitForActivePaneHookDescriptor(page)
    // Orca types only into a terminal that really runs an agent, so a program by that name waits there.
    await expect.poll(() => getTerminalContent(page)).toContain('%')
    await page.keyboard.type(`'${path.join(programs, 'claude')}'`)
    await page.keyboard.press('Enter')
    await expect.poll(() => getTerminalContent(page)).toContain('READY')
    const agentPty = await page.evaluate(
      (tabId) => window.__store!.getState().ptyIdsByTabId[tabId]![0]!,
      agent.paneKey.split(':')[0]!
    )

    const frame = await openBrowser(page, folder)
    await shoot(page, '1-opened')

    await page.keyboard.press('ArrowDown')
    await shows('b.ts')
    await expect(preview.getByText('forty-two')).toBeVisible()
    await shoot(page, '2-code')
    await page.keyboard.press('ArrowDown')
    await expect(preview.getByRole('heading', { name: 'Heading from c' })).toBeVisible()
    await page.keyboard.press('ArrowDown')
    await expect(preview.locator('img').first()).toBeVisible()
    await page.keyboard.press('ArrowDown')
    await expect(preview.getByText('No preview for this file type.')).toBeVisible()

    const browser = (await layout(page)).focused
    await page.keyboard.press('ArrowUp')
    await page.keyboard.press('ArrowUp')
    await shows('c.md')
    await page.keyboard.press('Enter')
    await expect.poll(async () => (await layout(page)).groups.length).toBe(2)
    await expect
      .poll(async () => {
        const now = await layout(page)
        const right = neighborSplit(now.tree, browser, 'right')
        return [now.focused === browser, now.groups.find((group) => group.id === right)?.type]
      })
      .toEqual([true, 'editor'])

    // The keyboard never left the list: the next file goes below the first one.
    await page.keyboard.press('ArrowUp')
    await shows('b.ts')
    await page.keyboard.press('Enter')
    await expect.poll(async () => (await layout(page)).groups.length).toBe(3)
    const opened = await layout(page)
    const first = neighborSplit(opened.tree, browser, 'right')!
    expect(
      neighborSplit(opened.tree, first, 'down') ?? neighborSplit(opened.tree, first, 'up')
    ).not.toBeNull()
    await shoot(page, '3-two-files')
    await page.keyboard.press('Enter')

    await page.keyboard.press('Space')
    await expect(menu.getByRole('menuitem')).toHaveText([
      /Preview in GlideBox/,
      /Refer to agent/,
      /Reveal in Finder/,
      /Open terminal here/
    ])
    expect((await layout(page)).groups).toHaveLength(3)
    await shoot(page, '4-menu')
    await page.keyboard.press('Escape')
    await expect(menu).toBeHidden()

    await page.keyboard.press('Space')
    await expect(menu).toBeVisible()
    await page.keyboard.press('2')
    // The stand-in has finished earlier work and waits for its next prompt.
    await page.evaluate(
      ({ paneKey, worktreeId }) =>
        window
          .__store!.getState()
          .setAgentStatus(
            paneKey,
            { state: 'done', agentType: 'claude', prompt: 'Earlier work' },
            undefined,
            undefined,
            { worktreeId }
          ),
      agent
    )
    await expect(page.getByText('New agent')).toBeVisible()
    await expect(page.getByRole('menu').getByText('Codex')).toHaveCount(0)
    await shoot(page, '5-agents')
    const agentRow = page.getByRole('menuitem', { name: /Earlier work/ })
    await expect(agentRow).toBeVisible()
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('Enter')
    // The path waits in the agent's prompt, quoted for its space, and its tab comes forward.
    await expect
      .poll(
        async () => (await getTerminalContentForPtyId(page, agentPty, 4000)).replace(/\s/g, ''),
        {
          timeout: 20_000
        }
      )
      .toContain(`"${path.join(folder, 'b.ts')}"`.replace(/\s/g, ''))
    await shoot(page, '5-referred')
    // Back to the file browser's tab.
    await page.getByRole('button', { name: `${path.basename(folder)} Close tab` }).click()
    await expect(frame.getByRole('listbox')).toBeFocused()

    await page.keyboard.press('ArrowUp')
    await page.keyboard.press('Enter')
    await expect(frame.getByRole('button', { name: 'a-folder' }).first()).toBeVisible()
    await shows('a-folder/inner.txt')
    await expect(frame.getByRole('option')).toHaveCount(1)
    await page.keyboard.press('Space')
    await expect(menu).toBeVisible()
    await page.keyboard.press('3')
    const fileBrowsers = async (): Promise<number> => (await fileBrowserTabs(page)).length
    const revealed = (): Promise<string[]> =>
      electronApp.evaluate(() => JSON.parse(process.env.GLIDEBOX_TEST_REVEALED ?? '[]'))
    await expect.poll(revealed).toEqual([path.join(folder, 'a-folder', 'inner.txt')])
    expect(await fileBrowsers()).toBe(1)
    await expect(frame.getByRole('listbox')).toBeFocused()
    // A folder is highlighted in the one around it, from the right-click menu too.
    await page.keyboard.press('ArrowLeft')
    await frame
      .locator(`.gbf-main [data-path="${path.join(folder, 'a-folder')}"]`)
      .click({ button: 'right' })
    await page.getByRole('menuitem', { name: 'Reveal in Finder' }).click()
    await expect.poll(revealed).toContain(path.join(folder, 'a-folder'))
    expect(await fileBrowsers()).toBe(1)
    await shoot(page, '6-revealed')

    // A terminal below the browser that is already in the highlighted folder, and for a file in the one around it.
    const groupsBefore = (await layout(page)).groups.map(({ id }) => id)
    const openTerminalHere = async (expected: string): Promise<void> => {
      const known = groupsBefore.length
      await expect(frame.getByRole('listbox')).toBeFocused()
      await page.keyboard.press('Space')
      await expect(menu).toBeVisible()
      await page.keyboard.press('4')
      await expect.poll(async () => (await layout(page)).groups.length).toBe(known + 1)
      const now = await layout(page)
      expect(neighborSplit(now.tree, browser, 'down')).toBe(now.focused)
      await expect.poll(() => getTerminalContent(page), { timeout: 20_000 }).toContain('%')
      // The split is there before its terminal is; a person waits for the cursor.
      await expect(page.locator('.xterm-helper-textarea:focus')).toHaveCount(1)
      await page.keyboard.type('echo "at:$PWD:"')
      await page.keyboard.press('Enter')
      await expect
        .poll(async () => (await getTerminalContent(page)).replace(/\s/g, ''))
        .toContain(`at:${expected}:`.replace(/\s/g, ''))
      await shoot(page, `6-terminal-${path.basename(expected)}`)
      await page.keyboard.type('exit')
      await page.keyboard.press('Enter')
      await expect.poll(async () => (await layout(page)).groups.length).toBe(known)
      await frame.locator('.gbf-bar').click({ position: { x: 120, y: 3 } })
      await expect(frame.getByRole('listbox')).toBeFocused()
    }
    await openTerminalHere(path.join(folder, 'a-folder'))
    await page.keyboard.press('ArrowDown')
    await shows('b.ts')
    await openTerminalHere(folder)

    // An open file's tab offers the same hand-over, aimed at the agent that is running.
    await page.getByRole('button', { name: 'b.ts Close tab' }).click({ button: 'right' })
    await expect(page.getByRole('menuitem', { name: 'Open in GlideBox Finder' })).toBeVisible()
    await page.getByRole('menuitem', { name: 'Refer to agent' }).click()
    await expect(agentRow).toBeVisible()
    await page.keyboard.press('Escape')

    // From the project's own file list, into the file browser that is already open.
    await page.getByText('README.md', { exact: true }).first().click({ button: 'right' })
    await page.getByRole('menuitem', { name: 'Open in GlideBox Finder' }).click()
    const visible = page.locator('[data-glidebox-file-browser]').filter({ visible: true })
    await expect(visible.locator('[data-glidebox-file-preview$="README.md"]')).toBeVisible({
      timeout: 20_000
    })
    expect(await fileBrowsers()).toBe(1)

    // A file browser runs no program, and a reloaded window remembers where each one was.
    expect((await fileBrowserTabs(page)).map(({ ptys }) => ptys)).toEqual([0])
    await page.reload()
    await waitForSessionReady(page)
    await expect(visible.locator('[data-glidebox-file-preview$="README.md"]')).toBeVisible({
      timeout: 30_000
    })
    await shoot(page, '7-reloaded')
  } finally {
    rmSync(folder, { recursive: true, force: true })
    rmSync(programs, { recursive: true, force: true })
  }
})

test('works with the mouse, changes files and keeps a view per tab', async ({
  orcaPage: page,
  electronApp
}) => {
  // Starts the whole app, and drives it at a person's pace.
  test.setTimeout(120_000)
  const folder = sampleFolder()
  const file = (name: string): string => path.join(folder, name)
  // A clipboard of its own, so a run neither reads nor replaces what the person at this Mac copied.
  // It starts with another app's file and is slow, so a quick paste must wait for the copy.
  const foreign = path.join(sampleFolder(), 'c.md')
  await electronApp.evaluate(({ ipcMain }, copied) => {
    let filePaths = [copied]
    const answer = (channel: string, handler: (value: unknown) => unknown): void => {
      ipcMain.removeHandler(channel)
      ipcMain.handle(channel, (_event, value: unknown) => handler(value))
    }
    answer('clipboard:readPasteContent', () => ({
      text: '',
      filePaths,
      linkHtml: '',
      hasImage: null
    }))
    answer('clipboard:writeText', () => {
      filePaths = []
    })
    answer('clipboard:writeFile', async (value) => {
      // ast-grep-ignore: test-no-real-time-wait -- the slow clipboard is the point
      await new Promise((done) => setTimeout(done, 300))
      const { filePath } = Object(value)
      filePaths = [filePath]
      return { ok: true }
    })
  }, foreign)
  // The real one would leave every test run's files in this Mac's Trash.
  await electronApp.evaluate(({ shell }) => {
    shell.trashItem = async (item) => {
      const { rename } = process.getBuiltinModule('node:fs/promises')
      await rename(item, `${item}.in-the-trash`)
    }
  })
  try {
    await waitForSessionReady(page)
    await waitForActiveWorktree(page)
    await waitForActiveTerminalManager(page)
    const browser = await openBrowser(page, folder)
    const row = (name: string): Locator =>
      browser.locator(`.gbf-browse [data-path="${file(name)}"]`)
    const marked = browser.locator('[data-marked]')
    const name = browser.locator('.gbf-name-input')

    // Selecting with the mouse, then with the keyboard.
    await row('b.ts').click()
    await expect(row('b.ts')).toHaveAttribute('data-cursor', '')
    await row('d.png').click({ modifiers: ['Shift'] })
    await expect(marked).toHaveCount(3)
    await row('c.md').click({ modifiers: ['Meta'] })
    await expect(marked).toHaveCount(2)
    await shoot(page, 'm1-selected')
    await row('b.ts').click()
    await expect(marked).toHaveCount(0)
    await page.keyboard.press('Shift+ArrowDown')
    await expect(marked).toHaveCount(2)
    await page.keyboard.press('Escape')
    await expect(marked).toHaveCount(0)

    // New folder, new file, rename.
    await page.keyboard.press('Control+Shift+N')
    await expect(name).toBeFocused()
    await page.keyboard.type('made')
    await page.keyboard.press('Enter')
    await expect(row('made')).toHaveAttribute('data-cursor', '')
    await expect(browser.getByRole('listbox')).toBeFocused()
    await page.keyboard.press('Control+N')
    await page.keyboard.type('new.txt')
    await shoot(page, 'm2-naming')
    await page.keyboard.press('Enter')
    await expect(row('new.txt')).toHaveAttribute('data-cursor', '')
    await expect(browser.getByRole('listbox')).toBeFocused()
    await page.keyboard.press('Control+R')
    await expect(name).toHaveValue('new.txt')
    // Only the name is selected, not the ending.
    await page.keyboard.type('renamed')
    await page.keyboard.press('Enter')
    await expect(row('renamed.txt')).toHaveAttribute('data-cursor', '')
    expect(existsSync(file('new.txt'))).toBe(false)
    await page.keyboard.press('Control+R')
    await page.keyboard.type('never')
    await page.keyboard.press('Escape')
    await expect(name).toBeHidden()
    expect(existsSync(file('renamed.txt'))).toBe(true)

    // Copy into the same folder and into another one, from the right-click menu.
    await row('b.ts').click()
    await page.keyboard.press('Meta+C')
    await page.keyboard.press('Meta+V')
    await expect(row('b copy.ts')).toBeVisible()
    await row('b copy.ts').click({ button: 'right' })
    await shoot(page, 'm3-right-click')
    await page.getByRole('menuitem', { name: 'Cut' }).click()
    await row('made').dblclick()
    await expect(browser.getByText('This folder is empty.').first()).toBeVisible()
    await browser.getByRole('listbox').click({ button: 'right', position: { x: 300, y: 300 } })
    await page.getByRole('menuitem', { name: /^Paste/ }).click()
    await expect(row('made/b copy.ts')).toBeVisible()
    expect(existsSync(file('b copy.ts'))).toBe(false)

    // Dragging onto the path moves it back.
    await row('made/b copy.ts').dragTo(browser.locator(`.gbf-path [data-drop-folder="${folder}"]`))
    await expect.poll(() => existsSync(file('b copy.ts'))).toBe(true)
    await page.keyboard.press('ArrowLeft')
    await expect(row('made')).toHaveAttribute('data-cursor', '')

    // Dropped on a terminal, a file's path is typed there.
    const terminal = await page.evaluate(() => {
      const state = window.__store!.getState()
      const tabs = state.tabsByWorktree[state.activeWorktreeId!] ?? []
      const plain = tabs.find((tab) => !tab.shellOverride?.startsWith('glidebox-files'))!
      return { id: plain.id, pty: state.ptyIdsByTabId[plain.id]![0]! }
    })
    await page.evaluate((id) => {
      const state = window.__store!.getState()
      const worktreeId = state.activeWorktreeId!
      const tab = state.unifiedTabsByWorktree[worktreeId]!.find((one) => one.entityId === id)!
      state.dropUnifiedTab(tab.id, { groupId: tab.groupId, splitDirection: 'right' })
    }, terminal.id)
    await expect.poll(async () => (await layout(page)).groups.length).toBe(2)
    await row('c.md').dragTo(page.locator('.xterm-screen').filter({ visible: true }))
    await expect
      .poll(async () =>
        (await getTerminalContentForPtyId(page, terminal.pty, 4000)).replace(/\s/g, '')
      )
      .toContain('c.md')

    // Delete goes through the Trash, and asks first when that is switched on.
    await configure(page, { 'files.confirmTrash': true })
    await row('b copy.ts').click()
    await page.keyboard.press('Meta+Backspace')
    await expect(page.getByRole('dialog')).toContainText('Trash')
    await shoot(page, 'm4-trash')
    await page.getByRole('button', { name: 'Move to Trash' }).click()
    await expect(row('b copy.ts')).toHaveCount(0)
    expect(existsSync(file('b copy.ts.in-the-trash'))).toBe(true)
    await expect(browser.getByRole('listbox')).toBeFocused()

    // A file changed by someone else shows up by itself.
    writeFileSync(file('from-outside.txt'), 'hello')
    await expect(row('from-outside.txt')).toBeVisible()

    // Search narrows the list while the arrows still move through it.
    await page.keyboard.press('/')
    await page.keyboard.type('.ts')
    await expect(browser.locator('.gbf-main').getByRole('option')).toHaveCount(2)
    await page.keyboard.press('Escape')
    await expect(row('c.md')).toBeVisible()

    // Two tabs, two views; a new one starts with the view from Settings.
    await page.keyboard.press('3')
    await expect(browser.locator('.gbf-tile')).not.toHaveCount(0)
    await row('b.ts').click()
    await page.keyboard.press('ArrowRight')
    await expect(row('c.md')).toHaveAttribute('data-cursor', '')
    await page.keyboard.press('f')
    await expect(browser.getByRole('heading', { name: 'Heading from c' })).toBeVisible()
    await page.keyboard.press('f')
    await configure(page, { 'files.view': 'columns' })
    await page.getByRole('button', { name: 'New tab', exact: true }).first().click()
    await page
      .getByRole('button', { name: 'New File Browser' })
      .or(page.getByRole('menuitem', { name: 'New File Browser' }))
      .first()
      .click()
    await expect(browser).toHaveAttribute('data-view', 'columns')
    await page.getByRole('button', { name: `${path.basename(folder)} Close tab` }).click()
    await expect(browser).toHaveAttribute('data-view', 'gallery')
    await page.reload()
    await waitForSessionReady(page)
    await expect(browser).toHaveAttribute('data-view', 'gallery')
    await expect(row('c.md')).toHaveAttribute('data-cursor', '')
    expect(readFileSync(file('b.ts'), 'utf8')).toContain('forty-two')
    expect(readdirSync(file('made'))).toEqual([])
  } finally {
    rmSync(folder, { recursive: true, force: true })
  }
})

test('finds files in the folders below and takes you to them', async ({ orcaPage: page }) => {
  // Starts the whole app, and drives it at a person's pace.
  test.setTimeout(120_000)
  const folder = sampleFolder()
  const deep = path.join(folder, 'work', 'scenes', 'night')
  mkdirSync(deep, { recursive: true })
  writeFileSync(path.join(deep, 'Opening shot.md'), '# Deep heading')
  writeFileSync(path.join(deep, 'shotlist.txt'), 'one')
  writeFileSync(path.join(folder, 'work', 'shot.png'), Buffer.from(PNG, 'base64'))
  writeFileSync(path.join(folder, 'z-shot.txt'), 'own')
  try {
    await waitForSessionReady(page)
    await waitForActiveWorktree(page)
    await waitForActiveTerminalManager(page)
    const browser = await openBrowser(page, folder)
    const found = browser.locator('.gbf-main').getByRole('option')
    const names = (): Promise<string[]> => found.locator('.gbf-name').allTextContents()
    await page.keyboard.press('/')
    await page.keyboard.type('shot')
    // The folder's own match first, then the closest names below it.
    await expect.poll(names).toEqual(['z-shot.txt', 'shot.png', 'shotlist.txt', 'Opening shot.md'])
    await expect(found.nth(3)).toContainText('work/scenes/night')
    await shoot(page, 's1-found')
    await page.keyboard.type(' open')
    await expect.poll(names).toEqual(['Opening shot.md'])
    await page.keyboard.press('Enter')
    await expect(browser.getByRole('heading', { name: 'Deep heading' })).toBeVisible()

    // Renaming it keeps it in the list, although no index has heard of it yet.
    await page.keyboard.press('Control+R')
    await page.keyboard.type('Open shot 2')
    await page.keyboard.press('Enter')
    await expect.poll(names).toEqual(['Open shot 2.md'])
    expect(existsSync(path.join(deep, 'Open shot 2.md'))).toBe(true)

    await page.keyboard.press('3')
    await expect(browser.locator('.gbf-tile')).toHaveCount(1)
    await shoot(page, 's2-gallery')
    await page.keyboard.press('1')
    await page.keyboard.press('Meta+Enter')
    await expect.poll(names).toEqual(['Open shot 2.md', 'shotlist.txt'])
    await expect(
      browser.locator(`.gbf-main [data-path="${path.join(deep, 'Open shot 2.md')}"]`)
    ).toHaveAttribute('data-cursor', '')

    await goTo(page, browser, folder)
    await page.keyboard.press('/')
    await page.keyboard.type('nowhere')
    await expect(browser.getByText('Nothing here matches "nowhere".')).toBeVisible()
    await page.keyboard.press('Escape')
    await configure(page, { 'files.searchBelow': false })
    await page.keyboard.press('/')
    await page.keyboard.type('shot')
    await expect.poll(names).toEqual(['z-shot.txt'])
  } finally {
    rmSync(folder, { recursive: true, force: true })
  }
})

test('follows the theme in every view', async ({ orcaPage: page, electronApp }) => {
  // Starts the whole app, and drives it at a person's pace.
  test.setTimeout(180_000)
  const folder = sampleFolder()
  if (SAMPLES) {
    cpSync(SAMPLES, folder, { recursive: true })
  }
  try {
    await waitForSessionReady(page)
    await waitForActiveWorktree(page)
    await waitForActiveTerminalManager(page)
    await electronApp.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()[0]?.setContentSize(1600, 960)
    )
    const theme = (name: 'dark' | 'light'): Promise<void> =>
      page.evaluate((value) => window.__store!.getState().updateSettings({ theme: value }), name)
    await theme('dark')
    const browser = await openBrowser(page, folder)
    const row = browser.locator(`.gbf-browse [data-path="${path.join(folder, 'b.ts')}"]`)
    const background = (): Promise<string> =>
      browser.evaluate((element) => getComputedStyle(element).backgroundColor)
    await row.click()
    const plain = await background()
    for (const [key, view] of [
      ['1', 'list'],
      ['2', 'columns'],
      ['3', 'gallery']
    ] as const) {
      await page.keyboard.press(key)
      await expect(browser).toHaveAttribute('data-view', view)
      await expect(row).toBeVisible()
      if (SHOTS) {
        // ast-grep-ignore: test-no-real-time-wait -- thumbnails, only for pictures a person looks at
        await page.waitForTimeout(2500)
      }
      await shoot(page, `t-${view}-dark`)
    }

    // Changing the app's own colours changes the browser with them.
    await configure(page, {
      'colors.dark': { '--background': 'rgb(20, 30, 48)', '--ring': 'rgb(255, 140, 0)' }
    })
    await expect.poll(background).toBe('rgb(20, 30, 48)')
    expect(plain).not.toBe('rgb(20, 30, 48)')
    await shoot(page, 't-gallery-own-theme')
    // The browser's own colours win over the theme's.
    await configure(page, {
      'files.backgroundColor': 'rgb(40, 10, 40)',
      'files.folderColor': 'rgb(255, 200, 0)',
      'files.rowHeight': 44,
      'files.view': 'list'
    })
    await page.keyboard.press('1')
    await expect.poll(background).toBe('rgb(40, 10, 40)')
    await expect.poll(async () => (await row.boundingBox())?.height).toBe(44)
    await shoot(page, 't-list-own-colours')
    await configure(page, {
      'colors.dark': null,
      'files.backgroundColor': null,
      'files.folderColor': null,
      'files.rowHeight': null
    })
    await theme('light')
    await expect.poll(background).not.toBe(plain)
    await shoot(page, 't-list-light')
    await page.keyboard.press('3')
    await shoot(page, 't-gallery-light')
    await page.keyboard.press('2')
    await shoot(page, 't-columns-light')
    await theme('dark')

    // In a narrow split the preview moves below and the list keeps only the names.
    await page.keyboard.press('1')
    await page.keyboard.press('Enter')
    await expect.poll(async () => (await layout(page)).groups.length).toBe(2)
    await expect(browser).toHaveAttribute('data-narrow', '')
    await shoot(page, 't-list-narrow')
    await page.keyboard.press('2')
    await shoot(page, 't-columns-narrow')
    await page.keyboard.press('3')
    await shoot(page, 't-gallery-narrow')
    await page.keyboard.press('?')
    await expect(page.getByRole('dialog')).toContainText('File browser keys')
    await shoot(page, 't-keys')
    await page.keyboard.press('Escape')
    await expect(browser.getByRole('listbox')).toBeFocused()
    await page.keyboard.press('o')
    await expect(page.getByRole('menuitemradio', { name: 'Size' })).toBeVisible()
    await shoot(page, 't-options')
    await page.getByRole('menuitem', { name: 'All settings' }).click()
    const heading = page.getByText('File browser look', { exact: true })
    await heading.scrollIntoViewIfNeeded()
    await expect(heading).toBeVisible()
    await shoot(page, 't-settings')
  } finally {
    rmSync(folder, { recursive: true, force: true })
  }
})

test('keeps the keyboard wherever it is clicked, and colours icons by type', async ({
  orcaPage: page
}) => {
  // Starts the whole app, and drives it at a person's pace.
  test.setTimeout(120_000)
  const folder = sampleFolder()
  for (const name of [
    'clip.mov',
    'title.aep',
    'cut.prproj',
    'cover.psd',
    'data.json',
    'song.wav'
  ]) {
    writeFileSync(path.join(folder, name), '')
  }
  for (const name of [
    'run.sh',
    'app.py',
    'page.html',
    'look.css',
    'conf.yml',
    'doc.pdf',
    'App.tsx'
  ]) {
    writeFileSync(path.join(folder, name), 'text\n')
  }
  try {
    await waitForSessionReady(page)
    await waitForActiveWorktree(page)
    await waitForActiveTerminalManager(page)
    const browser = await openBrowser(page, folder)
    const list = browser.getByRole('listbox')
    const row = (name: string): Locator =>
      browser.locator(`.gbf-browse [data-path="${path.join(folder, name)}"]`)
    await row('c.md').click()
    await expect(browser.getByRole('heading', { name: 'Heading from c' })).toBeVisible()

    // After a click on each part of the tab, 2 and 1 still switch the view.
    const crumbs = browser.locator('.gbf-path')
    const parts: [string, () => Promise<void>][] = [
      ['the top bar', () => browser.locator('.gbf-bar').click({ position: { x: 120, y: 3 } })],
      [
        'the space behind the path',
        async () => {
          const box = (await crumbs.boundingBox())!
          await page.mouse.click(box.x + box.width - 4, box.y + box.height / 2)
        }
      ],
      ['a view button', () => browser.getByRole('radio', { name: /List/ }).click()],
      ['the preview heading', () => browser.locator('.gbf-preview header').click()],
      ['the preview', () => browser.getByRole('heading', { name: 'Heading from c' }).click()],
      [
        'the tab itself',
        () => page.getByRole('button', { name: `${path.basename(folder)} Close tab` }).click()
      ]
    ]
    for (const [part, click] of parts) {
      await test.step(part, async () => {
        await click()
        await expect(list).toBeFocused()
        await page.keyboard.press('2')
        await expect(browser).toHaveAttribute('data-view', 'columns')
        await page.keyboard.press('1')
        await expect(browser).toHaveAttribute('data-view', 'list')
      })
    }
    // Back where it started, the Back button is disabled, and a click on it still keeps the keys here.
    const back = browser.getByRole('button', { name: 'Back to where you were' })
    await back.click()
    await expect(back).toBeDisabled()
    await back.click({ force: true })
    await expect(list).toBeFocused()
    await goTo(page, browser, folder)

    await page.keyboard.press('3')
    await browser.locator('.gbf-slider [role="slider"]').click()
    await expect(list).toBeFocused()
    await page.keyboard.press('1')

    const color = (name: string): Promise<string> =>
      row(name)
        .locator('.gbf-icon')
        .evaluate((icon) => getComputedStyle(icon).color)
    const shown = await Promise.all(
      ['b.ts', 'c.md', 'clip.mov', 'data.json', 'a-folder'].map(color)
    )
    expect(new Set(shown).size).toBe(shown.length)
    await shoot(page, 'i1-icons')
    await configure(page, {
      'files.icon.video': 'rgb(1, 2, 3)',
      'files.iconTypes': 'md=#040506',
      'files.folderColor': 'rgb(7, 8, 9)'
    })
    await expect.poll(() => color('clip.mov')).toBe('rgb(1, 2, 3)')
    await expect.poll(() => color('c.md')).toBe('rgb(4, 5, 6)')
    await expect.poll(() => color('a-folder')).toBe('rgb(7, 8, 9)')
    expect(await color('b.ts')).toBe(shown[0])
    await configure(page, {
      'files.icon.video': null,
      'files.iconTypes': null,
      'files.folderColor': null,
      'files.icons': 'plain'
    })
    await expect.poll(() => color('clip.mov')).toBe(await color('b.ts'))
    await configure(page, { 'files.icons': 'app' })
    await expect(row('b.ts').locator('svg.gbf-icon')).toBeVisible()
    await configure(page, { 'files.icons': null })
    await page.evaluate(() => window.__store!.getState().updateSettings({ theme: 'light' }))
    await page.keyboard.press('3')
    await shoot(page, 'i2-gallery-light')
    await page.keyboard.press('1')
    await shoot(page, 'i3-list-light')
  } finally {
    rmSync(folder, { recursive: true, force: true })
  }
})
