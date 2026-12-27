// ast-grep-ignore: test-no-real-time-wait -- sets the scene for films, which run at a reader's pace

// The stage both film specs share: an app without this Mac's name in it, a made-up shop, sample files.
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, writeFileSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import { homedir, tmpdir, userInfo } from 'node:os'
import path from 'node:path'
import type { ElectronApplication, Locator, Page } from '@stablyai/playwright-test'
import { expect } from '@stablyai/playwright-test'
import { waitForActiveWorktree, waitForSessionReady } from '../desktop/renderer-probes/store'
import { waitForActiveTerminalManager } from '../terminal/layout/terminal-pane-operations'

const PAGE = `<!doctype html><meta name=viewport content="width=device-width"><title>Shop</title>
<style>body{margin:0;height:100vh;background:#f4f3f3;color:#1d1c1b;font:500 17px system-ui;padding:48px 32px;box-sizing:border-box;display:grid;align-content:start;gap:14px}
h1{font-size:34px;margin:0;letter-spacing:-.02em}p{margin:0;color:#555}button{justify-self:start;border:0;background:#050505;color:#f4f3f3;font:inherit;padding:12px 20px;border-radius:10px 0}</style>
<h1>Ready to ship</h1><p>3 items, 42.00</p><button>Place order</button>`

/** The made-up shop, on a port of its own. */
export async function serveSite(port = 0): Promise<{ server: Server; site: string }> {
  const server = createServer((_request, response) => {
    response.setHeader('content-type', 'text/html')
    response.end(PAGE)
  })
  await new Promise<void>((done) => server.listen(port, '127.0.0.1', done))
  const address = server.address()
  if (!address || typeof address === 'string') {
    throw new Error('The sample site has no port')
  }
  return { server, site: `http://localhost:${address.port}/` }
}

export const pause = (page: Page, ms: number): Promise<void> => page.waitForTimeout(ms)
export const configure = (page: Page, changes: Record<string, unknown>): Promise<unknown> =>
  page.evaluate((patch) => window.api.glidebox!.patch(patch), changes)
export const focusedSplit = (page: Page): Promise<string> =>
  page.evaluate(() => {
    const state = window.__store!.getState()
    return state.activeGroupIdByWorktree[state.activeWorktreeId!]!
  })
export const tabOf = (page: Page, split: string): Locator =>
  page.locator(`[data-tab-group-strip-id="${split}"] [data-tab-id]`).first()

export async function stage(page: Page, app: ElectronApplication): Promise<void> {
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

/** Types into the focused terminal as a command whose own line is wiped, so only `lines` show. */
export async function say(page: Page, name: string, lines: string): Promise<void> {
  const file = path.join(mkdtempSync(path.join(tmpdir(), 'gb-')), 's')
  writeFileSync(file, `\x1b]0;${name}\x07${lines}`)
  await page.keyboard.type(` PS1='$ '; clear; cat ${file}`)
  await page.keyboard.press('Enter')
  await pause(page, 700)
}

export const AGENT =
  '\n  \x1b[38;5;217m**\x1b[0m \x1b[1mCheckout form\x1b[0m\n\n  Read   src/checkout.ts\n  Edit   src/address.ts   \x1b[2m+24 -6\x1b[0m\n  Test   29 passed\n\n'
export const SERVER =
  '\n  \x1b[38;5;113m>_\x1b[0m \x1b[1mdev server\x1b[0m\n\n  Ready on localhost:3000\n  GET /checkout 200\n  GET /cart 200\n\n'

export async function splitWith(page: Page, keys: string, content: string): Promise<string> {
  const before = await focusedSplit(page)
  await configure(page, { 'open.newSplit': content })
  await page.keyboard.press(keys)
  await expect.poll(() => focusedSplit(page), { timeout: 20_000 }).not.toBe(before)
  await pause(page, 900)
  return focusedSplit(page)
}

export async function openSite(page: Page, site: string): Promise<void> {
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

export async function centre(target: Locator): Promise<{ x: number; y: number }> {
  const box = (await target.boundingBox())!
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

export async function newFileBrowser(page: Page, folder: string): Promise<Locator> {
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

export function sampleFolder(): string {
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
