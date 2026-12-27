// ast-grep-ignore: test-no-real-time-wait, test-timeout-needs-reason -- films the website clips; skipped in normal runs

// Films the clips on glidebox.app at 60 pictures a second, in the real app. Skipped unless GLIDEBOX_FILM=<folder> is
// set. `glidebox/site-film.sh` runs it and makes the videos.
import { mkdtempSync, writeFileSync } from 'node:fs'
import type { Server } from 'node:http'
import { tmpdir } from 'node:os'
import path from 'node:path'
import type { ElectronApplication, Locator, Page } from '@stablyai/playwright-test'
import { expect } from '@stablyai/playwright-test'
import { test } from '../desktop/electron-fixtures/orca-app'
import { waitForActivePaneHookDescriptor } from '../terminal/input/terminal-active-pane'
import { firstNote, makeNotes, makeSkills } from './glidebox-brain-samples'
import { Camera, middle } from './glidebox-film-camera'
import {
  AGENT,
  configure,
  focusedSplit,
  newFileBrowser,
  openSite,
  sampleFolder,
  say,
  serveSite,
  SERVER,
  splitWith,
  stage,
  tabOf
} from './glidebox-film-stage'
import { git, makeGh, makeRepos } from './glidebox-git-samples'

const OUT = process.env.GLIDEBOX_FILM
test.skip(!OUT, 'Only films the website when GLIDEBOX_FILM is set')
test.setTimeout(600_000)

// The shop says localhost:3000, as its server in the film does, whatever port it really has.
const PORT = 20_000 + Math.floor(Math.random() * 20_000)
const SITE = 'http://localhost:3000/'
test.use({
  orcaAppExtraArgs: [
    '--force-device-scale-factor=2',
    `--host-resolver-rules=MAP localhost:3000 127.0.0.1:${PORT}`
  ]
})
let server: Server
test.beforeAll(async () => {
  ;({ server } = await serveSite(PORT))
})
test.afterAll(() => server.close())

const ARROW = { left: 'ArrowLeft', right: 'ArrowRight', up: 'ArrowUp', down: 'ArrowDown' }
const LOOK = { 'splits.gap': 8, 'splits.padding': 8, 'splits.radius': 12 }

async function set(page: Page, app: ElectronApplication): Promise<void> {
  await stage(page, app)
  await page.evaluate(() =>
    window.__store!.getState().updateSettings({ terminalCursorBlink: false })
  )
  await configure(page, { ...LOOK, 'hints.show': false, 'drag.animation': 'live' })
  await say(page, 'agent', AGENT)
  // The camera has a pointer of its own.
  await page.evaluate(() =>
    document.querySelectorAll<HTMLElement>('body > div').forEach((node) => {
      if (node.style.zIndex === '2147483647') {
        node.remove()
      }
    })
  )
}

/** An agent on the left, the shop and its server on the right. */
async function threeSplits(page: Page): Promise<{ agent: string; shop: string; shell: string }> {
  const agent = await focusedSplit(page)
  const shop = await splitWith(page, 'Meta+d', 'browser')
  await openSite(page, SITE)
  const shell = await splitWith(page, 'Meta+Shift+D', 'terminal')
  await say(page, 'server', SERVER)
  return { agent, shop, shell }
}

const film = (page: Page, name: string, scene: (camera: Camera) => Promise<void>): Promise<void> =>
  Camera.film(page, path.join(OUT!, `${name}.mp4`), { x: 620, y: 420 }, scene)
const shown = (target: Locator) => (): Promise<boolean> => target.first().isVisible()
const bodyOf = async (page: Page, split: string) =>
  (await page.locator(`[data-tab-group-body-id="${split}"]`).boundingBox())!

test('every tab', async ({ orcaPage: page, electronApp }) => {
  await set(page, electronApp)
  // Four tabs in one split: agent, shop, server, files.
  for (const [content, fill] of [
    ['browser', () => openSite(page, SITE)],
    ['terminal', () => say(page, 'server', SERVER)]
  ] as const) {
    await splitWith(page, 'Meta+d', content)
    await fill()
    await page.keyboard.press(`Meta+Control+Shift+${ARROW.left}`)
    await page.waitForTimeout(600)
  }
  await newFileBrowser(page, sampleFolder())
  const splits = page.locator('[data-tab-group-body-id]').filter({ visible: true })
  await expect(splits).toHaveCount(1)
  const area = (await splits.first().boundingBox())!
  await film(page, 'every-tab', async (camera) => {
    const count = (n: number) => async (): Promise<boolean> => (await splits.count()) === n
    await camera.hold(350)
    await camera.press(`Meta+Control+Shift+${ARROW.right}`)
    await camera.until(count(2))
    await camera.hold(330)
    await camera.press(`Meta+Control+${ARROW.left}`)
    await camera.press(`Meta+Control+Shift+${ARROW.down}`)
    await camera.until(count(3))
    await camera.hold(330)
    await camera.press(`Meta+Control+${ARROW.up}`)
    await camera.press(`Meta+Control+Shift+${ARROW.right}`)
    await camera.hold(200)
    await camera.press(`Meta+Control+Shift+${ARROW.down}`)
    await camera.until(count(4))
    await camera.hold(420)
    const x = area.x + area.width / 2
    const y = area.y + area.height * 0.3
    await camera.drag({ x, y }, [
      { x: x - 210, y, ms: 520 },
      { x: x + 190, y, ms: 640 },
      { x: x - 60, y, ms: 440 }
    ])
    await camera.hold(200)
    await camera.press('Meta+Control+Equal')
    await camera.hold(700)
  })
})

test('drag', async ({ orcaPage: page, electronApp }) => {
  await set(page, electronApp)
  const { agent, shop, shell } = await threeSplits(page)
  const area = (await page.locator('.tab-group-canvas').first().boundingBox())!
  await film(page, 'drag', async (camera) => {
    await camera.hold(150)
    let to = await bodyOf(page, agent)
    await camera.drag(await middle(tabOf(page, shell)), [
      { x: to.x + to.width / 2, y: to.y + to.height - 40, hold: 160 }
    ])
    await camera.hold(380)
    await camera.drag(await middle(tabOf(page, shop)), [
      { x: area.x + 4, y: area.y + area.height * 0.3, ms: 600, hold: 620 }
    ])
    await camera.hold(420)
    // Each place it passes shows itself, before the drop.
    const [last] = await page
      .locator('[data-tab-group-strip-id] [data-tab-id]')
      .filter({ hasText: 'server' })
      .all()
    to = await bodyOf(page, agent)
    await camera.drag(await middle(last), [
      { x: to.x + 40, y: to.y + to.height / 2, ms: 460, hold: 160 },
      { x: to.x + to.width / 2, y: to.y + 40, ms: 380, hold: 160 },
      { x: to.x + to.width - 40, y: to.y + to.height / 2, ms: 380, hold: 220 }
    ])
    await camera.hold(700)
  })
})

test('look', async ({ orcaPage: page, electronApp }) => {
  await set(page, electronApp)
  await threeSplits(page)
  type Tone = [background: number[], bar: number[], gap: number[]]
  const BASE: Tone = [
    [16, 16, 15],
    [22, 22, 21],
    [5, 5, 5]
  ]
  const SEA: Tone = [
    [14, 36, 47],
    [22, 52, 66],
    [6, 18, 25]
  ]
  const PLUM: Tone = [
    [42, 22, 48],
    [62, 34, 70],
    [20, 10, 24]
  ]
  const paint =
    (from: Tone, to: Tone) =>
    (part: number): Promise<unknown> => {
      const [background, bar, gap] = from.map(
        (colour, i) =>
          `#${colour
            .map((c, k) =>
              Math.round(c + (to[i][k] - c) * part)
                .toString(16)
                .padStart(2, '0')
            )
            .join('')}`
      )
      return configure(page, {
        'colors.dark': { '--background': background, '--tab-bar': bar },
        'splits.gapColor': gap
      })
    }
  const space = (from: [number, number], to: [number, number]) => (part: number) => {
    const [gap, radius] = from.map((n, i) => Math.round(n + (to[i] - n) * part))
    return configure(page, {
      'splits.gap': gap,
      'splits.padding': gap,
      'splits.radius': radius
    })
  }
  await paint(BASE, BASE)(1)
  await film(page, 'layout-look', async (camera) => {
    await camera.hold(250)
    await camera.sweep(560, space([8, 12], [26, 34]))
    await camera.sweep(460, space([26, 34], [12, 18]))
    for (const step of [
      { 'tabBar.shape': 'pill' },
      { 'tabBar.side': 'bottom' },
      { 'tabBar.side': 'left' },
      { 'tabBar.side': 'right' },
      { 'tabBar.side': null }
    ]) {
      await configure(page, step)
      await camera.hold(380)
    }
    await camera.sweep(520, paint(BASE, SEA))
    await camera.hold(200)
    await camera.sweep(520, paint(SEA, PLUM))
    await camera.hold(200)
    await configure(page, { 'tabBar.shape': null })
    await camera.sweep(520, async (part) => {
      await paint(PLUM, BASE)(part)
      await space([12, 18], [8, 12])(part)
    })
    await camera.hold(250)
  })
})

test('ring', async ({ orcaPage: page, electronApp }) => {
  await set(page, electronApp)
  await configure(page, { 'attention.width': 4 })
  const pane = await waitForActivePaneHookDescriptor(page)
  await threeSplits(page)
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
  await film(page, 'agent-ring', async (camera) => {
    await camera.hold(450)
    await report('done')
    await camera.hold(1700)
    await report('working')
    await camera.hold(300)
    await report('blocked')
    await camera.hold(1700)
    await camera.press(`Meta+Control+${ARROW.left}`)
    await camera.hold(600)
  })
})

test('files', async ({ orcaPage: page, electronApp }) => {
  await set(page, electronApp)
  const browser = await newFileBrowser(page, sampleFolder())
  await film(page, 'file-browser', async (camera) => {
    const walk = async (key: string, times: number, each = 200): Promise<void> => {
      for (let i = 0; i < times; i++) {
        await camera.press(key)
        await camera.hold(each)
      }
    }
    await camera.hold(250)
    await walk(ARROW.down, 4)
    await camera.press('2')
    await camera.hold(450)
    await walk(ARROW.up, 2)
    await camera.press('3')
    await camera.hold(350)
    await walk(ARROW.right, 3, 200)
    await walk(ARROW.left, 2, 200)
    await camera.press('1')
    await camera.hold(200)
    await camera.press('/')
    await camera.type('launch', 55)
    await camera.until(shown(browser.locator('.gbf-main').getByText('launch shots.md')))
    await camera.hold(350)
    await camera.type(' shots', 50)
    await camera.press('Enter')
    await camera.hold(1100)
  })
})

test('file menu', async ({ orcaPage: page, electronApp }) => {
  await set(page, electronApp)
  const agent = await waitForActivePaneHookDescriptor(page)
  // GlideBox hands files to agents only, so a stand-in runs under Claude's name.
  const program = path.join(mkdtempSync(path.join(tmpdir(), 'gb-')), 'claude')
  const screen = JSON.stringify(`\x1b[2J\x1b[3J\x1b[H\x1b]0;agent\x07${AGENT}> `)
  writeFileSync(
    program,
    `#!${process.execPath}\nprocess.title = 'claude'\nprocess.stdout.write(${screen})\nprocess.stdin.setRawMode(true)\nprocess.stdin.on('data', (typed) => process.stdout.write(String(typed).replace(/\\x1b\\[20[01]~/g, '')))\n`,
    { mode: 0o755 }
  )
  await page.keyboard.type(` ${program}`)
  await page.keyboard.press('Enter')
  await page.waitForTimeout(1500)
  // The stand-in has finished its work and waits for its next prompt.
  await page.evaluate(
    ({ paneKey, worktreeId }) =>
      window
        .__store!.getState()
        .setAgentStatus(
          paneKey,
          { state: 'done', agentType: 'claude', prompt: 'Checkout form' },
          undefined,
          undefined,
          { worktreeId }
        ),
    agent
  )
  const browser = await newFileBrowser(page, sampleFolder())
  await page.keyboard.press(`Meta+Control+Shift+${ARROW.right}`)
  const row = (name: string): Locator => browser.locator('.gbf-main').getByText(name).first()
  const splits = page.locator('[data-tab-group-body-id]').filter({ visible: true })
  await expect(splits).toHaveCount(2)
  // Once before the film, so that the editor is loaded.
  await row('launch.md').click()
  await page.keyboard.press('Space')
  await page.keyboard.press('1')
  await expect(splits).toHaveCount(3)
  await page.waitForTimeout(1500)
  await page.locator('[data-tab-id]').filter({ hasText: 'launch.md' }).click()
  await page.keyboard.press('Meta+w')
  await expect(splits).toHaveCount(2)
  await row('agent.png').click()
  await page.waitForTimeout(500)
  await film(page, 'file-menu', async (camera) => {
    await camera.hold(250)
    for (let i = 0; i < 2; i++) {
      await camera.press(ARROW.down)
      await camera.hold(200)
    }
    await camera.press('Space')
    await camera.hold(560)
    await camera.press('1')
    await camera.until(async () => (await splits.count()) === 3)
    await camera.hold(800)
    await camera.click(row('checkout.ts'), 420)
    await camera.hold(150)
    await camera.press('Space')
    await camera.hold(480)
    await camera.press('2')
    const waiting = page.getByRole('menuitem', { name: /Checkout form/ })
    await camera.until(shown(waiting))
    await camera.hold(380)
    await camera.click(waiting, 380)
    await camera.hold(1500)
  })
})

test('turn into', async ({ orcaPage: page, electronApp }) => {
  await set(page, electronApp)
  await splitWith(page, 'Meta+d', 'terminal')
  await page.keyboard.type(` cd ${sampleFolder()}`)
  await page.keyboard.press('Enter')
  await say(page, 'server', SERVER)
  const picker = page.getByRole('dialog', { name: 'Turn split into' })
  await film(page, 'turn-into', async (camera) => {
    const turn = async (into: string, there: Locator): Promise<void> => {
      await camera.press('Meta+Control+T')
      await camera.until(shown(picker.getByRole('combobox')))
      await camera.hold(260)
      await camera.type(into, 60)
      await camera.hold(140)
      await camera.press('Enter')
      await camera.until(shown(there))
    }
    await camera.hold(350)
    await turn('file', page.locator('[data-glidebox-file-browser]').filter({ visible: true }))
    await camera.hold(800)
    const bar = page.locator('[data-orca-browser-address-bar="true"]').filter({ visible: true })
    await turn('brow', bar)
    await camera.click(bar.last(), 300)
    await bar.last().fill('')
    await camera.type('localhost:3000', 32)
    await camera.press('Enter')
    await camera.until(shown(page.locator('[data-tab-id]').filter({ hasText: 'Shop' })), 4000)
    await camera.hold(900)
    await page.evaluate(() => {
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur()
      }
    })
    await turn('term', page.locator('.xterm-screen').filter({ visible: true }).nth(1))
    await camera.hold(700)
  })
})

test('git', async ({ orcaPage: page, electronApp }) => {
  const { folder, remotes } = makeRepos('/private/tmp')
  const programs = mkdtempSync(path.join(tmpdir(), 'glidebox-gh-'))
  makeGh(programs, remotes)
  await electronApp.evaluate((_electron, first) => {
    process.env.PATH = `${first}:${process.env.PATH}`
  }, programs)
  await set(page, electronApp)
  await configure(page, { 'git.folders': folder })
  await page.getByRole('button', { name: 'New tab', exact: true }).first().click()
  await page.waitForTimeout(600)
  await page
    .getByRole('button', { name: 'New Git Tab' })
    .or(page.getByRole('menuitem', { name: 'New Git Tab' }))
    .first()
    .click()
  const tab = page.locator('[data-glidebox-git]').filter({ visible: true })
  const row = (name: string): Locator => tab.locator(`[data-row$="${name}"]`)
  await expect(row('/bird-log')).toContainText('behind')
  await expect(row('/tide-clock')).toBeVisible()
  await page.waitForTimeout(1200)
  const last = (repo: string): string => git(path.join(folder, repo), 'log', '-1', '--format=%s')

  await film(page, 'git-tab', async (camera) => {
    await camera.hold(800)
    await camera.press('2')
    await camera.hold(450)
    await camera.click(row('/recipe-box'))
    await camera.hold(500)
    await camera.click(row('/garden-planner'), 300)
    await camera.hold(500)
    await camera.press('3')
    await camera.hold(500)
    await camera.click(row('/bird-log'))
    await camera.hold(250)
    await camera.press(ARROW.right)
    await camera.until(async () => last('bird-log') === 'Saw a heron')
    await camera.hold(1300)
  })

  await row('/garden-planner').dblclick()
  await expect(tab.getByRole('region', { name: 'Ready to commit' })).toBeVisible()
  await page.waitForTimeout(500)
  await tab.getByRole('listbox').first().focus()
  await page.keyboard.press('2')
  await expect(tab.getByText('Not staged')).toBeVisible()
  await expect(page.getByText('bird-log: pulled')).toBeHidden({ timeout: 15_000 })
  await page.evaluate(() => document.getElementById('film-pointer')?.remove())
  await film(page, 'git-commit', async (camera) => {
    await camera.hold(200)
    await camera.click(tab.locator('[data-row="u:src/menu.ts"]'))
    const line = tab.getByRole('checkbox', { name: 'Pick line 21' })
    await camera.until(shown(line))
    await camera.hold(250)
    await camera.click(line)
    const stageLine = tab.getByRole('button', { name: 'Stage 1 line' })
    await camera.until(shown(stageLine))
    await camera.click(stageLine, 360)
    await camera.hold(450)
    await camera.click(tab.getByRole('radiogroup', { name: 'View' }).getByRole('radio').last())
    const seeds = tab.locator('[data-row="u:src/seeds.ts"]')
    await camera.until(shown(seeds))
    await camera.hold(250)
    await camera.drag(await middle(seeds), [
      { ...(await middle(tab.getByRole('region', { name: 'Ready to commit' }))), hold: 150 }
    ])
    await camera.hold(450)
    await tab.getByRole('listbox').focus()
    await camera.press('c')
    await camera.type('Add a seed list', 38)
    await camera.hold(150)
    await camera.press('Meta+Enter')
    await camera.until(async () => last('garden-planner') === 'Add a seed list')
    const push = tab.getByRole('button', { name: 'Push 2' })
    await camera.until(shown(push))
    await camera.hold(250)
    await camera.click(push.first())
    const left = tab.getByRole('button', { name: /^Push/ })
    await camera.until(async () => (await left.count()) === 0, 4000)
    await camera.hold(1100)
  })
})

test('brain', async ({ orcaPage: page, electronApp }) => {
  await set(page, electronApp)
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
  await page.waitForTimeout(6000) // the Brain looks at its files again after five seconds
  await page.getByRole('button', { name: 'New tab', exact: true }).first().click()
  await page.waitForTimeout(600)
  await page
    .getByRole('button', { name: 'New Brain Tab' })
    .or(page.getByRole('menuitem', { name: 'New Brain Tab' }))
    .first()
    .click()
  const tab = page.locator('[data-glidebox-brain]').filter({ visible: true })
  await expect(tab).toBeFocused()
  await page.keyboard.press('2')
  await expect(tab.getByRole('radio', { name: /^Skills [1-9]/ })).toBeVisible({ timeout: 30_000 })
  // Once before the film, so that the graph and the page of a note are loaded.
  await tab.locator('.gbb-main [data-ref]').first().click()
  await page.waitForTimeout(800)
  await page.keyboard.press('Escape')
  await page.keyboard.press('4')
  await page.waitForTimeout(2500)
  await page.keyboard.press('2')
  await page.waitForTimeout(800)
  await film(page, 'brain', async (camera) => {
    await camera.hold(350)
    await camera.press('/')
    await camera.type('checkout', 55)
    const found = tab.locator('.gbb-main [data-ref]', { hasText: 'Checkout tests need' })
    await camera.until(async () => (await tab.locator('.gbb-main [data-ref]').count()) === 2)
    await camera.hold(200)
    await camera.click(found, 380)
    await camera.until(shown(tab.getByRole('article', { name: 'Entry' })))
    await camera.hold(900)
    await camera.press('4')
    await camera.hold(900)
    await camera.press('Escape')
    await camera.press('Escape')
    await camera.hold(500)
    await camera.click(tab.getByRole('radio', { name: '3D' }), 380)
    await camera.hold(500)
    const stageBox = (await tab.locator('.gbb-stage').boundingBox())!
    const y = stageBox.y + stageBox.height * 0.75
    await camera.drag({ x: stageBox.x + stageBox.width * 0.72, y }, [
      { x: stageBox.x + stageBox.width * 0.3, y: y - 60, ms: 1100 }
    ])
    await camera.hold(700)
  })
})
