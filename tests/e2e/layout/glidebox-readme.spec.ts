// ast-grep-ignore: test-no-real-time-wait, test-no-polling-loop, test-timeout-needs-reason -- films the README at a reader's pace; skipped in normal runs

// Films the GlideBox features in the README, frame by frame, in the real app. Skipped unless GLIDEBOX_README=<folder>
// is set. `glidebox/readme.sh` runs it and turns the frames into docs/assets/glidebox/*.webp.
import { mkdirSync, mkdtempSync, readdirSync, copyFileSync, writeFileSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import { homedir, tmpdir, userInfo } from 'node:os'
import path from 'node:path'
import type { ElectronApplication, Locator, Page } from '@stablyai/playwright-test'
import { expect } from '@stablyai/playwright-test'
import { test } from '../desktop/electron-fixtures/orca-app'
import { waitForActiveWorktree, waitForSessionReady } from '../desktop/renderer-probes/store'
import { waitForActivePaneHookDescriptor } from '../terminal/input/terminal-active-pane'
import { waitForActiveTerminalManager } from '../terminal/layout/terminal-pane-operations'
import { firstNote, makeNotes, makeSkills } from './glidebox-brain-samples'
import { git, makeGh, makeRepos } from './glidebox-git-samples'

const OUT = process.env.GLIDEBOX_README
test.skip(!OUT, 'Only films the README when GLIDEBOX_README is set')
test.setTimeout(240_000)

const FRAME_MS = 100
const PAGE = `<!doctype html><meta name=viewport content="width=device-width"><title>Shop</title>
<style>body{margin:0;height:100vh;background:#f4f3f3;color:#1d1c1b;font:500 17px system-ui;padding:48px 32px;box-sizing:border-box;display:grid;align-content:start;gap:14px}
h1{font-size:34px;margin:0;letter-spacing:-.02em}p{margin:0;color:#555}button{justify-self:start;border:0;background:#050505;color:#f4f3f3;font:inherit;padding:12px 20px;border-radius:10px 0}</style>
<h1>Ready to ship</h1><p>3 items, 42.00</p><button>Place order</button>`

let server: Server
let site = ''
test.beforeAll(async () => {
  server = createServer((_request, response) => {
    response.setHeader('content-type', 'text/html')
    response.end(PAGE)
  })
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
  const address = server.address()
  if (!address || typeof address === 'string') {
    throw new Error('The sample site has no port')
  }
  site = `http://localhost:${address.port}/`
})
test.afterAll(() => server.close())

const pause = (page: Page, ms: number): Promise<void> => page.waitForTimeout(ms)
const configure = (page: Page, changes: Record<string, unknown>): Promise<unknown> =>
  page.evaluate((patch) => window.api.glidebox!.patch(patch), changes)
const focusedSplit = (page: Page): Promise<string> =>
  page.evaluate(() => {
    const state = window.__store!.getState()
    return state.activeGroupIdByWorktree[state.activeWorktreeId!]!
  })
const tabOf = (page: Page, split: string): Locator =>
  page.locator(`[data-tab-group-strip-id="${split}"] [data-tab-id]`).first()

async function stage(page: Page, app: ElectronApplication): Promise<void> {
  // New shells must not show this Mac's name. The app runs with its own home folder.
  const home = await app.evaluate(() => process.env.HOME!)
  if (home === homedir() || home === userInfo().homedir) {
    throw new Error('The film must not write to the real home folder')
  }
  writeFileSync(path.join(home, '.zshrc'), "PS1='$ '\nprintf '\\e]0;terminal\\a'\n")
  await waitForSessionReady(page)
  await waitForActiveWorktree(page)
  await waitForActiveTerminalManager(page)
  await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0]!.setContentSize(1040, 650)
  )
  await page.evaluate(async () => {
    window.localStorage.setItem('orca.browser.markup-draw-hint-seen', 'true')
    const state = window.__store!.getState()
    await state.updateSettings({
      theme: 'dark',
      floatingTerminalEnabled: false,
      claudeCodeThemeSyncOffer: 'settled'
    })
    state.setSidebarOpen(false)
    state.setRightSidebarOpen(false)
    // The test repo's made-up name says nothing to a reader.
    const rename = (): void => {
      const texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
      while (texts.nextNode()) {
        const text = texts.currentNode
        if (text instanceof Text && text.data.includes('orca-e2e-repo')) {
          text.data = text.data.replace(/orca-e2e-repo-\w+/g, 'acme')
        }
      }
    }
    rename()
    new MutationObserver(rename).observe(document.body, {
      childList: true,
      characterData: true,
      subtree: true
    })
    // The app's own announcements would cover the scene.
    const quiet = document.createElement('style')
    quiet.textContent = '[role="complementary"] { display: none }'
    document.head.append(quiet)
    // Screenshots have no pointer, so draw one that follows the mouse.
    const dot = document.createElement('div')
    dot.style.cssText =
      'position:fixed;left:-40px;top:-40px;width:18px;height:18px;margin:-9px;border-radius:50%;background:#f4f3f3;border:2px solid #050505;box-sizing:border-box;z-index:2147483647;pointer-events:none'
    document.body.append(dot)
    window.addEventListener(
      'pointermove',
      (event) =>
        Object.assign(dot.style, { left: `${event.clientX}px`, top: `${event.clientY}px` }),
      true
    )
  })
  await configure(page, { 'splits.gap': 6, 'splits.padding': 6, 'splits.radius': 10 })
  await pause(page, 800)
}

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

/** Types into the focused terminal as a command whose own line is wiped, so only `lines` show. */
async function say(page: Page, name: string, lines: string): Promise<void> {
  const file = path.join(mkdtempSync(path.join(tmpdir(), 'gb-')), 's')
  writeFileSync(file, `\x1b]0;${name}\x07${lines}`)
  await page.keyboard.type(` PS1='$ '; clear; cat ${file}`)
  await page.keyboard.press('Enter')
  await pause(page, 700)
}

const AGENT =
  '\n  \x1b[38;5;217m**\x1b[0m \x1b[1mCheckout form\x1b[0m\n\n  Read   src/checkout.ts\n  Edit   src/address.ts   \x1b[2m+24 -6\x1b[0m\n  Test   29 passed\n\n'
const SERVER =
  '\n  \x1b[38;5;113m>_\x1b[0m \x1b[1mdev server\x1b[0m\n\n  Ready on localhost:3000\n  GET /checkout 200\n  GET /cart 200\n\n'

async function splitWith(page: Page, keys: string, content: string): Promise<string> {
  const before = await focusedSplit(page)
  await configure(page, { 'open.newSplit': content })
  await page.keyboard.press(keys)
  await expect.poll(() => focusedSplit(page), { timeout: 20_000 }).not.toBe(before)
  await pause(page, 900)
  return focusedSplit(page)
}

async function openSite(page: Page): Promise<void> {
  const bar = page
    .locator('[data-orca-browser-address-bar="true"]')
    .filter({ visible: true })
    .last()
  await bar.click()
  await bar.fill(site)
  await bar.press('Enter')
  await pause(page, 1200)
  // The page has the keyboard now, where Playwright cannot type; give it back to the window.
  await page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur()
    }
  })
}

async function glide(page: Page, x: number, y: number, steps = 22): Promise<void> {
  await page.mouse.move(x, y, { steps })
}

async function centre(target: Locator): Promise<{ x: number; y: number }> {
  const box = (await target.boundingBox())!
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

async function newFileBrowser(page: Page, folder: string): Promise<Locator> {
  await page.getByRole('button', { name: 'New tab', exact: true }).last().click()
  await page
    .getByRole('button', { name: 'New File Browser' })
    .or(page.getByRole('menuitem', { name: 'New File Browser' }))
    .first()
    .click()
  const browser = page.locator('[data-glidebox-file-browser]').filter({ visible: true })
  await expect(browser.getByRole('listbox')).toBeFocused()
  await configure(page, { 'files.pinned': folder })
  await browser.locator(`.gbf-places [data-path="${folder}"]`).click()
  await pause(page, 900)
  await page.keyboard.press('s') // the places column would show the test folder's name
  await pause(page, 300)
  return browser
}

function sampleFolder(): string {
  const folder = path.join(mkdtempSync('/private/tmp/gb-'), 'acme', 'site', 'launch')
  mkdirSync(path.join(folder, 'notes', 'film'), { recursive: true })
  const samples = process.env.GLIDEBOX_README_SAMPLES
  for (const name of samples ? readdirSync(samples) : []) {
    copyFileSync(path.join(samples!, name), path.join(folder, name))
  }
  writeFileSync(path.join(folder, 'notes', 'todo.md'), '# To do\n\n- Film the splits\n')
  writeFileSync(
    path.join(folder, 'notes', 'film', 'launch shots.md'),
    '# Launch shots\n\n1. Splits that rearrange\n2. The ring around an agent\n3. One window, everything in it\n'
  )
  writeFileSync(path.join(folder, 'notes', 'launch-day.md'), '# Launch day\n\nShip at ten.\n')
  writeFileSync(
    path.join(folder, 'launch.md'),
    '# Launch plan\n\nOne workspace. Your terms.\n\n1. Build the page\n2. Make the film\n3. Ship both from one window\n'
  )
  writeFileSync(
    path.join(folder, 'theme.json'),
    '{\n  "splits.gap": 12,\n  "splits.radius": 16\n}\n'
  )
  writeFileSync(
    path.join(folder, 'checkout.ts'),
    'export const total = (items: number[]) =>\n  items.reduce((a, b) => a + b, 0)\n'
  )
  return folder
}

test('splits', async ({ orcaPage: page, electronApp }) => {
  await stage(page, electronApp)
  await say(page, 'agent', AGENT)
  await film(page, 'every-tab', async () => {
    await pause(page, 900)
    await splitWith(page, 'Meta+d', 'browser')
    await openSite(page)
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
  await openSite(page)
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
  await openSite(page)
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
  await openSite(page)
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
    await openSite(page)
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
