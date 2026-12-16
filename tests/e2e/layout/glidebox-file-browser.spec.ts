// The file browser tab: superfile inside GlideBox, its live preview, its menu, and files opening in their own split.
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import type { Page } from '@stablyai/playwright-test'
import { expect } from '@stablyai/playwright-test'
import { test } from '../desktop/electron-fixtures/orca-app'
import { waitForActiveWorktree, waitForSessionReady } from '../desktop/renderer-probes/store'
import { waitForActivePaneHookDescriptor } from '../terminal/input/terminal-active-pane'
import { getTerminalContent } from '../terminal/layout/terminal-pane-identity'
import { getTerminalContentForPtyId } from '../terminal/lifecycle/terminal-pty-readiness'
import { waitForActiveTerminalManager } from '../terminal/layout/terminal-pane-operations'
import { neighborSplit } from '../../../src/shared/glidebox/split-layout'

test.skip(process.platform !== 'darwin', 'GlideBox bundles superfile on macOS only')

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

test('browses, previews, opens files in their own split and offers the menu', async ({
  orcaPage: page
}) => {
  test.setTimeout(120_000)
  const folder = realpathSync(mkdtempSync(path.join(tmpdir(), 'glidebox files ')))
  mkdirSync(path.join(folder, 'a-folder'))
  writeFileSync(path.join(folder, 'a-folder', 'inner.txt'), 'inside')
  writeFileSync(path.join(folder, 'b.ts'), "export const answer = 'forty-two'\n")
  writeFileSync(path.join(folder, 'c.md'), '# Heading from c\n\nText.')
  writeFileSync(path.join(folder, 'd.png'), Buffer.from(PNG, 'base64'))
  writeFileSync(path.join(folder, 'e.zip'), Buffer.from([0x50, 0x4b, 3, 4, 0, 0, 0, 0, 0, 1]))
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

    await page.getByRole('button', { name: 'New tab', exact: true }).first().click()
    await page
      .getByRole('button', { name: 'New File Browser' })
      .or(page.getByRole('menuitem', { name: 'New File Browser' }))
      .first()
      .click()
    const frame = page.locator('[data-glidebox-file-browser]')
    await expect(frame).toBeVisible()
    await expect(frame.getByText('Starting…')).toBeHidden({ timeout: 20_000 })
    await shoot(page, '1-opened')

    // Same terminal path the app uses to send it somewhere.
    await page.evaluate((target) => {
      const state = window.__store!.getState()
      const tab = (state.tabsByWorktree[state.activeWorktreeId!] ?? []).find((candidate) =>
        candidate.shellOverride?.startsWith('glidebox-files')
      )!
      window.api.pty.write(
        state.ptyIdsByTabId[tab.id]![0]!,
        `\x1b[200~glidebox:go:${btoa(target)}\x1b[201~`,
        'driving'
      )
    }, folder)
    await expect(frame.getByRole('button', { name: path.basename(folder) })).toBeVisible()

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
      /Open in finder/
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
    await frame.getByRole('button', { name: path.basename(folder) }).click()

    await page.keyboard.press('ArrowUp')
    await page.keyboard.press('Enter')
    await expect(frame.getByRole('button', { name: 'a-folder' })).toBeVisible()
    await shows('a-folder/inner.txt')
    await page.keyboard.press('Space')
    await expect(menu).toBeVisible()
    await page.keyboard.press('3')
    const fileBrowsers = (): Promise<number> =>
      page.evaluate(() => {
        const state = window.__store!.getState()
        return (state.tabsByWorktree[state.activeWorktreeId!] ?? []).filter((tab) =>
          tab.shellOverride?.startsWith('glidebox-files')
        ).length
      })
    await expect.poll(fileBrowsers).toBe(2)
    await expect(
      frame.filter({ visible: true }).getByRole('button', { name: 'a-folder' })
    ).toBeVisible({ timeout: 20_000 })
    await shoot(page, '6-second-browser')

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
    expect(await fileBrowsers()).toBe(2)

    // A reloaded window learns again what is highlighted.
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
