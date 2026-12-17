// The Git tab: its three views over several repos, the everyday steps from change to GitHub, and Undo.
// Git is real. GitHub is a small program by gh's name, so nothing leaves this computer.
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import type { Locator, Page } from '@stablyai/playwright-test'
import { expect } from '@stablyai/playwright-test'
import { test } from '../desktop/electron-fixtures/orca-app'
import { waitForActiveWorktree, waitForSessionReady } from '../desktop/renderer-probes/store'
import { waitForActiveTerminalManager } from '../terminal/layout/terminal-pane-operations'

test.skip(process.platform === 'win32', 'The stand-in for gh is a shell script')

const SHOTS = process.env.GLIDEBOX_SHOTS

async function shoot(page: Page, name: string): Promise<void> {
  if (SHOTS) {
    mkdirSync(SHOTS, { recursive: true })
    // ast-grep-ignore: test-no-real-time-wait -- only for pictures a person looks at
    await page.waitForTimeout(400)
    await page.screenshot({ path: path.join(SHOTS, `${name}.png`), scale: 'css' })
  }
}

const git = (folder: string, ...args: string[]): string =>
  execFileSync('git', ['-c', 'user.name=Robin', '-c', 'user.email=robin@example.com', ...args], {
    cwd: folder,
    encoding: 'utf8',
    stdio: ['pipe', 'pipe', 'pipe']
  }).trim()

const LINES = Array.from({ length: 24 }, (_, i) => `const line${i + 1} = ${i + 1}`)

/** A folder of made-up repos in every state the tab tells apart. */
function makeRepos(): { folder: string; remotes: string } {
  const folder = realpathSync(mkdtempSync(path.join(tmpdir(), 'glidebox git ')))
  const remotes = realpathSync(mkdtempSync(path.join(tmpdir(), 'glidebox-remotes-')))
  const make = (name: string, remote = true): string => {
    const repo = path.join(folder, name)
    mkdirSync(path.join(repo, 'src'), { recursive: true })
    git(repo, 'init', '-q', '-b', 'main')
    git(repo, 'config', 'user.name', 'Robin')
    git(repo, 'config', 'user.email', 'robin@example.com')
    writeFileSync(path.join(repo, 'src', 'menu.ts'), `${LINES.join('\n')}\n`)
    writeFileSync(path.join(repo, 'old-notes.md'), 'Old notes\n')
    git(repo, 'add', '-A')
    git(repo, 'commit', '-qm', 'Start the project')
    if (remote) {
      const there = path.join(remotes, `${name}.git`)
      git(folder, 'init', '-q', '--bare', '-b', 'main', there)
      git(repo, 'remote', 'add', 'origin', there)
      git(repo, 'push', '-q', '-u', 'origin', 'main')
    }
    return repo
  }
  const garden = make('garden-planner')
  writeFileSync(path.join(garden, 'src', 'beds.ts'), 'export const beds = 4\n')
  git(garden, 'add', '-A')
  git(garden, 'commit', '-qm', 'Count the beds')
  const changed = [...LINES]
  changed[2] = 'const line3 = "three"'
  changed.splice(20, 0, 'const added = true', 'const alsoAdded = true')
  writeFileSync(path.join(garden, 'src', 'menu.ts'), `${changed.join('\n')}\n`)
  writeFileSync(path.join(garden, 'src', 'seeds.ts'), 'export const seeds = []\n')
  rmSync(path.join(garden, 'old-notes.md'))

  const recipes = make('recipe-box', false)
  writeFileSync(path.join(recipes, 'soup.md'), 'Soup\n')

  const behind = make('bird-log')
  writeFileSync(path.join(behind, 'birds.md'), 'A heron\n')
  git(behind, 'add', '-A')
  git(behind, 'commit', '-qm', 'Saw a heron')
  git(behind, 'push', '-q')
  git(behind, 'reset', '-q', '--hard', 'HEAD~1')

  make('trail-maps')
  return { folder, remotes }
}

/** Plays GitHub for the two things the tab asks of gh: what is there, and a new private repo. */
function makeGh(programs: string, remotes: string): void {
  const now = new Date().toISOString()
  const hub = {
    data: {
      viewer: {
        login: 'robin',
        repositories: {
          nodes: [
            {
              nameWithOwner: 'robin/tide-clock',
              name: 'tide-clock',
              url: 'https://github.com/robin/tide-clock',
              isArchived: false,
              vulnerabilityAlerts: { totalCount: 0, nodes: [] },
              pullRequests: {
                nodes: [
                  {
                    number: 4,
                    title: 'Add spring tides',
                    url: 'https://github.com/robin/tide-clock/pull/4',
                    createdAt: now,
                    isDraft: false,
                    headRefName: 'spring',
                    author: { login: 'sam' },
                    statusCheckRollup: { state: 'SUCCESS' }
                  }
                ]
              },
              defaultBranchRef: null
            },
            {
              nameWithOwner: 'robin/old-blog',
              name: 'old-blog',
              url: 'https://github.com/robin/old-blog',
              isArchived: false,
              vulnerabilityAlerts: { totalCount: 0, nodes: [] },
              pullRequests: { nodes: [] },
              defaultBranchRef: null
            }
          ]
        }
      },
      search: { nodes: [{ url: 'https://github.com/robin/tide-clock/pull/4' }] }
    }
  }
  writeFileSync(path.join(programs, 'hub.json'), JSON.stringify(hub))
  writeFileSync(
    path.join(programs, 'gh'),
    `#!/bin/sh
case "$1 $2" in
  "api graphql") cat '${programs}/hub.json' ;;
  "repo create")
    git init -q --bare -b main '${remotes}'/"$3.git" &&
    git remote add origin '${remotes}'/"$3.git" && git push -q -u origin HEAD ;;
  *) echo "not here" >&2; exit 1 ;;
esac
`,
    { mode: 0o755 }
  )
}

async function openGitTab(page: Page): Promise<Locator> {
  await page.getByRole('button', { name: 'New tab', exact: true }).first().click()
  await page
    .getByRole('button', { name: 'New Git Tab' })
    .or(page.getByRole('menuitem', { name: 'New Git Tab' }))
    .first()
    .click()
  const tab = page.locator('[data-glidebox-git]').filter({ visible: true })
  await expect(tab.getByRole('listbox')).toBeFocused()
  return tab
}

test('shows every repo in three views and takes a change all the way to GitHub', async ({
  orcaPage: page,
  electronApp
}) => {
  // Starts the whole app, and drives it at a person's pace.
  test.setTimeout(150_000)
  const { folder, remotes } = makeRepos()
  const programs = mkdtempSync(path.join(tmpdir(), 'glidebox-gh-'))
  makeGh(programs, remotes)
  const garden = path.join(folder, 'garden-planner')
  const staged = (): string => git(garden, 'diff', '--cached', '--name-only')
  try {
    await electronApp.evaluate((_electron, first) => {
      process.env.PATH = `${first}:${process.env.PATH}`
    }, programs)
    await waitForSessionReady(page)
    await waitForActiveWorktree(page)
    await waitForActiveTerminalManager(page)
    await page.evaluate((at) => window.api.glidebox!.patch({ 'git.folders': at }), folder)

    const tab = await openGitTab(page)
    const row = (name: string): Locator => tab.locator(`[data-row$="/${name}"]`)

    // Inbox: says what is wrong, and puts the fix beside it.
    await expect(row('recipe-box')).toContainText('every commit exist only on this Mac')
    await expect(row('garden-planner')).toContainText('1 commit on main is not pushed')
    await expect(row('bird-log')).toContainText('main is 1 commit behind')
    await expect(row('tide-clock')).toContainText('sam asks for your review')
    await expect(tab.getByText('sam asks for your review of "Add spring tides"')).toBeVisible()
    await shoot(page, '1-inbox')

    await page.keyboard.press('2')
    await expect(tab.getByText('Only on GitHub')).toBeVisible()
    await expect(tab.locator('[data-row="robin/old-blog"]')).toContainText('Clone')
    await row('recipe-box').click()
    await expect(tab.getByText('If this disk fails, the work is gone.')).toBeVisible()
    await shoot(page, '2-table')

    // Tracks: the arrow moves a repo one step on.
    await page.keyboard.press('3')
    await row('bird-log').click()
    await shoot(page, '3-tracks')
    await page.keyboard.press('ArrowRight')
    await expect
      .poll(() => git(path.join(folder, 'bird-log'), 'log', '-1', '--format=%s'))
      .toBe('Saw a heron')

    // A repo that was nowhere else gets its private copy.
    await page.keyboard.press('1')
    await row('recipe-box').getByRole('button', { name: 'Back up to GitHub' }).click()
    await expect(page.getByRole('dialog')).toContainText('1 uncommitted change stays')
    await page.getByRole('dialog').getByRole('button', { name: 'Back up' }).click()
    await expect
      .poll(() => git(path.join(folder, 'recipe-box'), 'remote'), { timeout: 15_000 })
      .toBe('origin')

    // An open repo.
    await row('garden-planner').click()
    await page.keyboard.press('Enter')
    await expect(tab.getByText('Not committed')).toBeVisible()
    await tab.locator('[data-row="u:src/menu.ts"]').click()
    await expect(tab.getByText('const alsoAdded = true')).toBeVisible()
    await shoot(page, '4-open-inbox')
    await page.keyboard.press('2')
    await expect(tab.getByText('Not staged')).toBeVisible()

    // One line of a change, with the mouse.
    await tab.locator('[data-row="u:src/menu.ts"]').click()
    await tab.getByRole('checkbox', { name: 'Pick line 21' }).click()
    await tab.getByRole('button', { name: 'Stage 1 line' }).click()
    await expect.poll(staged).toBe('src/menu.ts')
    const inIndex = git(garden, 'show', ':src/menu.ts')
    expect(inIndex).toContain('const added = true')
    expect(inIndex).not.toContain('alsoAdded')
    await shoot(page, '5-open-table')

    // Discarding asks, and can be undone.
    await tab.locator('[data-row="u:src/seeds.ts"]').click()
    await page.keyboard.press('d')
    await page.getByRole('dialog').getByRole('button', { name: 'Discard' }).click()
    await expect.poll(() => git(garden, 'status', '--porcelain')).not.toContain('seeds.ts')
    await expect(tab.getByRole('button', { name: 'Undo discard (z)' })).toBeEnabled()
    await tab.getByRole('listbox').focus()
    await page.keyboard.press('z')
    await expect.poll(() => git(garden, 'status', '--porcelain')).toContain('seeds.ts')
    expect(readFileSync(path.join(garden, 'src', 'seeds.ts'), 'utf8')).toBe(
      'export const seeds = []\n'
    )

    // Commit what is staged, then push both commits.
    await page.keyboard.press('3')
    await shoot(page, '6-open-tracks')
    await tab
      .locator('[data-row="u:src/seeds.ts"]')
      .dragTo(tab.getByRole('region', { name: 'Ready to commit' }))
    await expect.poll(staged).toBe('src/menu.ts\nsrc/seeds.ts')
    await tab.getByRole('listbox').focus()
    await page.keyboard.press('c')
    await page.keyboard.type('Add a seed list')
    await page.keyboard.press('ControlOrMeta+Enter')
    await expect.poll(() => git(garden, 'log', '-1', '--format=%s')).toBe('Add a seed list')
    await tab.getByRole('button', { name: 'Push 2' }).first().click()
    await expect
      .poll(() => git(path.join(remotes, 'garden-planner.git'), 'log', '-1', '--format=%s'))
      .toBe('Add a seed list')
    await expect(tab.getByRole('button', { name: /^Push/ })).toHaveCount(0)

    await page.keyboard.press('Escape')
    await tab.getByRole('listbox').focus()
    await page.keyboard.press('Escape')
    await expect(tab.getByRole('listbox', { name: 'Repos' })).toBeVisible()
  } finally {
    for (const made of [folder, remotes, programs]) {
      rmSync(made, { recursive: true, force: true })
    }
  }
})

test('keeps its repo and view after a restart of the window, and fits a narrow split', async ({
  orcaPage: page
}) => {
  // Starts the whole app, and walks through every view twice.
  test.setTimeout(120_000)
  const { folder, remotes } = makeRepos()
  try {
    await waitForSessionReady(page)
    await waitForActiveWorktree(page)
    await waitForActiveTerminalManager(page)
    await page.evaluate(
      (at) => window.api.glidebox!.patch({ 'git.folders': at, 'git.github': false }),
      folder
    )
    const tab = await openGitTab(page)
    const narrow = async (): Promise<void> => {
      await page.evaluate(() => {
        const state = window.__store!.getState()
        const id = state.activeWorktreeId!
        state.createEmptySplitGroup(id, state.activeGroupIdByWorktree[id]!, 'right', {
          landing: true
        })
      })
    }
    await narrow()
    await page.locator('[data-glidebox-git]').filter({ visible: true }).getByRole('listbox').click()
    await narrow()
    const visible = page.locator('[data-glidebox-git]').filter({ visible: true })
    for (const [key, name] of [
      ['1', 'inbox'],
      ['2', 'table'],
      ['3', 'tracks']
    ] as const) {
      await visible.getByRole('listbox').focus()
      await page.keyboard.press(key)
      await shoot(page, `7-narrow-${name}`)
      await visible.locator('[data-row$="/garden-planner"]').dblclick()
      await expect(
        visible.getByText('Not committed').or(visible.getByText('menu.ts')).first()
      ).toBeVisible()
      await shoot(page, `8-narrow-open-${name}`)
      const [commit, split] = await Promise.all([
        visible.getByRole('button', { name: /^Commit (all|\d)/ }).boundingBox(),
        visible.boundingBox()
      ])
      expect(commit!.x + commit!.width).toBeLessThanOrEqual(split!.x + split!.width)
      if (key !== '3') {
        await visible.getByRole('listbox').focus()
        await page.keyboard.press('Escape')
      }
    }
    await page.reload()
    await waitForSessionReady(page)
    await expect(
      page.locator('[data-glidebox-git]').getByRole('region', { name: 'Ready to commit' })
    ).toBeVisible({ timeout: 30_000 })
    expect(await tab.count()).toBeGreaterThan(0)
  } finally {
    for (const made of [folder, remotes]) {
      rmSync(made, { recursive: true, force: true })
    }
  }
})
