// ast-grep-ignore: test-no-real-time-wait, test-no-polling-loop, test-timeout-needs-reason -- films the README at a reader's pace; skipped in normal runs

// Films the GlideBox features in the README, frame by frame, in the real app. Skipped unless GLIDEBOX_README=<folder>
// is set. `glidebox/readme.sh` runs it and turns the frames into docs/assets/glidebox/*.webp.
import { mkdirSync, mkdtempSync } from 'node:fs'
import type { Server } from 'node:http'
import { tmpdir } from 'node:os'
import path from 'node:path'
import type { Locator, Page } from '@stablyai/playwright-test'
import { expect } from '@stablyai/playwright-test'
import { test } from '../desktop/electron-fixtures/orca-app'
import { waitForActivePaneHookDescriptor } from '../terminal/input/terminal-active-pane'
import { firstNote, makeNotes, makeSkills } from './glidebox-brain-samples'
import {
  AGENT,
  centre,
  configure,
  focusedSplit,
  newFileBrowser,
  openSite,
  pause,
  sampleFolder,
  say,
  serveSite,
  SERVER,
  splitWith,
  stage,
  tabOf
} from './glidebox-film-stage'
import { git, makeGh, makeRepos } from './glidebox-git-samples'

const OUT = process.env.GLIDEBOX_README
test.skip(!OUT, 'Only films the README when GLIDEBOX_README is set')
test.setTimeout(240_000)

const FRAME_MS = 100

let server: Server
let site = ''
test.beforeAll(async () => {
  ;({ server, site } = await serveSite())
})
test.afterAll(() => server.close())

/** Runs the scene while saving a picture every FRAME_MS. */
async function film(page: Page, name: string, scene: () => Promise<void>): Promise<void> {
  const folder = path.join(OUT!, name)
  mkdirSync(folder, { recursive: true })
  let running = true
  const started = Date.now()
  const camera = (async () => {
    while (running) {
      const at = Date.now()
      await page.screenshot({
        path: path.join(folder, `${String(at - started).padStart(6, '0')}.png`),
        scale: 'device',
        animations: 'allow',
        caret: 'initial'
      })
      await pause(page, Math.max(0, FRAME_MS - (Date.now() - at)))
    }
  })()
  try {
    await scene()
  } finally {
    running = false
    await camera
  }
}

async function glide(page: Page, x: number, y: number, steps = 22): Promise<void> {
  await page.mouse.move(x, y, { steps })
}

test('splits', async ({ orcaPage: page, electronApp }) => {
  await stage(page, electronApp)
  await say(page, 'agent', AGENT)
  await film(page, 'every-tab', async () => {
    await pause(page, 900)
    await splitWith(page, 'Meta+d', 'browser')
    await openSite(page, site)
    await splitWith(page, 'Meta+Shift+D', 'terminal')
    await say(page, 'server', SERVER)
    await page.keyboard.press('Meta+Control+ArrowLeft')
    await splitWith(page, 'Meta+Shift+D', 'markdown')
    await page.keyboard.type('# Launch plan\nBuild the page, then film it.', { delay: 35 })
    await pause(page, 2000)
  })
})

test('drag', async ({ orcaPage: page, electronApp }) => {
  await stage(page, electronApp)
  await configure(page, { 'drag.animation': 'live' })
  const agent = await focusedSplit(page)
  await say(page, 'agent', AGENT)
  const site = await splitWith(page, 'Meta+d', 'browser')
  await openSite(page, site)
  const shell = await splitWith(page, 'Meta+Shift+D', 'terminal')
  await say(page, 'server', SERVER)
  const area = (await page.locator('.tab-group-canvas').first().boundingBox())!
  const carry = async (split: string, x: number, y: number, hold: number): Promise<void> => {
    const from = await centre(tabOf(page, split))
    await glide(page, from.x, from.y)
    await page.mouse.down()
    await glide(page, from.x + 14, from.y + 14, 5)
    await glide(page, x, y, 30)
    await pause(page, hold)
    await page.mouse.up()
    await pause(page, 1100)
  }
  await film(page, 'drag', async () => {
    await pause(page, 700)
    // An edge of one split, then the whole left side of the workspace.
    const target = (await page.locator(`[data-tab-group-body-id="${agent}"]`).boundingBox())!
    await carry(shell, target.x + target.width / 2, target.y + target.height - 30, 900)
    await carry(site, area.x + 3, area.y + area.height / 2, 1500)
    await pause(page, 900)
  })
})

test('look', async ({ orcaPage: page, electronApp }) => {
  await stage(page, electronApp)
  await configure(page, { 'splits.gap': null, 'splits.padding': null, 'splits.radius': null })
  await say(page, 'agent', AGENT)
  await splitWith(page, 'Meta+d', 'browser')
  await openSite(page, site)
  await splitWith(page, 'Meta+Shift+D', 'terminal')
  await say(page, 'server', SERVER)
  await film(page, 'layout-look', async () => {
    const steps: Record<string, unknown>[] = [
      {},
      { 'splits.gap': 6, 'splits.padding': 6 },
      { 'splits.gap': 14, 'splits.padding': 14, 'splits.radius': 16 },
      { 'tabBar.shape': 'pill' },
      { 'tabBar.side': 'bottom' },
      { 'tabBar.side': 'left' },
      {
        'colors.dark': { '--background': '#10202a', '--tab-bar': '#16303d' },
        'splits.gapColor': '#081319'
      },
      {
        'colors.dark': { '--background': '#1d1420', '--tab-bar': '#2c1d30' },
        'splits.gapColor': '#120b14',
        'tabBar.side': null
      }
    ]
    for (const step of steps) {
      await configure(page, step)
      await pause(page, 1100)
    }
  })
})

test('ring', async ({ orcaPage: page, electronApp }) => {
  await stage(page, electronApp)
  await configure(page, { 'attention.width': 4 })
  await say(page, 'agent', AGENT)
  const pane = await waitForActivePaneHookDescriptor(page)
  await splitWith(page, 'Meta+d', 'browser')
  await openSite(page, site)
  await splitWith(page, 'Meta+Shift+D', 'terminal')
  await say(page, 'server', SERVER)
  const report = (state: 'working' | 'blocked' | 'done'): Promise<void> =>
    page.evaluate(
      ({ paneKey, worktreeId, state }) =>
        window
          .__store!.getState()
          .setAgentStatus(
            paneKey,
            { state, agentType: 'claude', prompt: 'Checkout form' },
            undefined,
            undefined,
            { worktreeId }
          ),
      { ...pane, state }
    )
  await report('working')
  await film(page, 'agent-ring', async () => {
    await pause(page, 1000)
    await report('done')
    await pause(page, 2000)
    await report('working')
    await pause(page, 500)
    await report('blocked')
    await pause(page, 3600)
    await page.keyboard.press('Meta+Control+ArrowLeft')
    await pause(page, 1400)
  })
})

test('files', async ({ orcaPage: page, electronApp }) => {
  await stage(page, electronApp)
  await say(page, 'agent', AGENT)
  const browser = await newFileBrowser(page, sampleFolder())
  await film(page, 'file-browser', async () => {
    await pause(page, 700)
    for (let i = 0; i < 3; i++) {
      await page.keyboard.press('ArrowDown')
      await pause(page, 650)
    }
    await page.keyboard.press('2')
    await pause(page, 1500)
    await page.keyboard.press('3')
    await pause(page, 1200)
    await page.keyboard.press('ArrowRight')
    await pause(page, 700)
    await page.keyboard.press('ArrowRight')
    await pause(page, 1200)
    // Search reaches the folders below.
    await page.keyboard.press('1')
    await pause(page, 500)
    await page.keyboard.press('/')
    await page.keyboard.type('launch', { delay: 110 })
    await expect(browser.locator('.gbf-main').getByText('launch shots.md')).toBeVisible()
    await pause(page, 1100)
    await page.keyboard.type(' shots', { delay: 110 })
    await page.keyboard.press('Enter')
    await pause(page, 1900)
  })
})

test('file menu', async ({ orcaPage: page, electronApp }) => {
  await stage(page, electronApp)
  await say(page, 'agent', AGENT)
  const browser = await newFileBrowser(page, sampleFolder())
  await browser.locator('.gbf-main').getByText('launch.md').click()
  await film(page, 'file-menu', async () => {
    await pause(page, 700)
    await page.keyboard.press('ArrowDown')
    await pause(page, 600)
    await page.keyboard.press('Space')
    await pause(page, 1500)
    await page.keyboard.press('1')
    await pause(page, 2200)
  })
  await expect(browser).toBeVisible()
})

test('turn into', async ({ orcaPage: page, electronApp }) => {
  await stage(page, electronApp)
  await say(page, 'agent', AGENT)
  await splitWith(page, 'Meta+d', 'terminal')
  await page.keyboard.type(` cd ${sampleFolder()}`)
  await page.keyboard.press('Enter')
  await say(page, 'server', SERVER)
  const picker = page.getByRole('dialog', { name: 'Turn split into' })
  const turn = async (into: string): Promise<void> => {
    await page.keyboard.press('Meta+Control+T')
    await expect(picker.getByRole('combobox')).toBeFocused()
    await pause(page, 1000)
    await page.keyboard.type(into, { delay: 110 })
    await pause(page, 500)
    await page.keyboard.press('Enter')
    await expect(picker).toBeHidden()
  }
  await film(page, 'turn-into', async () => {
    await pause(page, 900)
    await turn('file')
    await pause(page, 2000)
    await turn('brow')
    await pause(page, 900)
    await openSite(page, site)
    await pause(page, 1400)
  })
})

test('git', async ({ orcaPage: page, electronApp }) => {
  const { folder, remotes } = makeRepos('/private/tmp')
  const programs = mkdtempSync(path.join(tmpdir(), 'glidebox-gh-'))
  makeGh(programs, remotes)
  await electronApp.evaluate((_electron, first) => {
    process.env.PATH = `${first}:${process.env.PATH}`
  }, programs)
  await stage(page, electronApp)
  await say(page, 'agent', AGENT)
  await configure(page, { 'git.folders': folder })
  await page.getByRole('button', { name: 'New tab', exact: true }).first().click()
  await page
    .getByRole('button', { name: 'New Git Tab' })
    .or(page.getByRole('menuitem', { name: 'New Git Tab' }))
    .first()
    .click()
  const tab = page.locator('[data-glidebox-git]').filter({ visible: true })
  const row = (name: string): Locator => tab.locator(`[data-row$="${name}"]`)
  const press = async (target: Locator): Promise<void> => {
    const { x, y } = await centre(target)
    await glide(page, x, y)
    await pause(page, 250)
    await target.click()
  }
  await expect(row('/bird-log')).toContainText('behind')
  await expect(row('/tide-clock')).toBeVisible()
  // The test repo itself is in no film.
  await pause(page, 1200)

  await film(page, 'git-tab', async () => {
    await pause(page, 2200)
    await page.keyboard.press('2')
    await pause(page, 900)
    await press(row('/recipe-box'))
    await pause(page, 1700)
    await page.keyboard.press('3')
    await pause(page, 1100)
    await press(row('/bird-log'))
    await pause(page, 600)
    await page.keyboard.press('ArrowRight')
    await expect
      .poll(() => git(path.join(folder, 'bird-log'), 'log', '-1', '--format=%s'))
      .toBe('Saw a heron')
    await pause(page, 2400)
  })

  await row('/garden-planner').dblclick()
  await expect(tab.getByRole('region', { name: 'Ready to commit' })).toBeVisible()
  await pause(page, 500)
  await tab.getByRole('listbox').first().focus()
  await page.keyboard.press('2')
  await expect(tab.getByText('Not staged')).toBeVisible()
  await expect(page.getByText('bird-log: pulled')).toBeHidden({ timeout: 15_000 })
  await film(page, 'git-commit', async () => {
    await pause(page, 600)
    await press(tab.locator('[data-row="u:src/menu.ts"]'))
    await pause(page, 1000)
    await press(tab.getByRole('checkbox', { name: 'Pick line 21' }))
    await press(tab.getByRole('button', { name: 'Stage 1 line' }))
    await pause(page, 1100)
    await press(tab.getByRole('radiogroup', { name: 'View' }).getByRole('radio').last())
    await pause(page, 1200)
    const from = await centre(tab.locator('[data-row="u:src/seeds.ts"]'))
    const to = await centre(tab.getByRole('region', { name: 'Ready to commit' }))
    await glide(page, from.x, from.y)
    await page.mouse.down()
    await glide(page, to.x, to.y)
    await pause(page, 300)
    await page.mouse.up()
    await pause(page, 900)
    await tab.getByRole('listbox').focus()
    await page.keyboard.press('c')
    await page.keyboard.type('Add a seed list', { delay: 55 })
    await pause(page, 400)
    await page.keyboard.press('Meta+Enter')
    await expect
      .poll(() => git(path.join(folder, 'garden-planner'), 'log', '-1', '--format=%s'))
      .toBe('Add a seed list')
    await pause(page, 900)
    await press(tab.getByRole('button', { name: 'Push 2' }).first())
    await expect(tab.getByRole('button', { name: /^Push/ })).toHaveCount(0, { timeout: 15_000 })
    await pause(page, 2000)
  })
})

test('brain', async ({ orcaPage: page, electronApp }) => {
  await stage(page, electronApp)
  const home = await electronApp.evaluate(() => process.env.HOME!)
  makeSkills(home)
  await configure(page, { 'brain.on': true })
  await page.evaluate(async (note) => {
    const state = window.__store!.getState()
    const { path: cwd } = Object.values(state.worktreesByRepo)
      .flat()
      .find(({ id }) => id === state.activeWorktreeId)!
    await window.api.glidebox!.brain.save(cwd, note)
  }, firstNote)
  makeNotes(home)
  await pause(page, 6000) // the Brain looks at its files again after five seconds
  await say(page, 'agent', AGENT)
  await page.getByRole('button', { name: 'New tab', exact: true }).first().click()
  await pause(page, 600) // the menu slides in
  await page
    .getByRole('button', { name: 'New Brain Tab' })
    .or(page.getByRole('menuitem', { name: 'New Brain Tab' }))
    .first()
    .click()
  const tab = page.locator('[data-glidebox-brain]').filter({ visible: true })
  await expect(tab).toBeFocused()
  await page.keyboard.press('2')
  await expect(tab.getByText('Basket survives sign-in')).toBeVisible()
  await expect(tab.getByRole('radio', { name: /^Skills [1-9]/ })).toBeVisible({ timeout: 30_000 })
  await pause(page, 1200)

  await film(page, 'brain', async () => {
    await pause(page, 1300)
    await page.keyboard.press('/')
    await page.keyboard.type('checkout', { delay: 110 })
    const found = tab.locator('.gbb-main [data-ref]', { hasText: 'Checkout tests need' })
    await expect(found).toBeVisible()
    await pause(page, 900)
    const { x, y } = await centre(found)
    await glide(page, x, y)
    await found.click()
    await expect(tab.getByRole('article', { name: 'Entry' })).toContainText('fake bank')
    await pause(page, 2400)
    await page.keyboard.press('4')
    await pause(page, 2400)
    await page.keyboard.press('Escape')
    await pause(page, 500)
    await page.keyboard.press('Escape')
    await pause(page, 2800)
  })
})
