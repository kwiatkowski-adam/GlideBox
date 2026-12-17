import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from 'vitest'
import { awayEvents, joinRepos, repoState } from './git-needs'
import { changedLines, gitHubSlug, lineKey, parseDiff, parseStatus, patchOf } from './git-parse'
import type { HubRepo, RepoSummary } from './git-tab'

const NOW = Date.UTC(2026, 11, 17, 12)
const DAY = 86_400_000

const local = (changes: Partial<RepoSummary>): RepoSummary => ({
  path: '/r',
  name: 'r',
  branch: 'main',
  head: 'a',
  upstream: 'origin/main',
  ahead: 0,
  behind: 0,
  changes: 0,
  conflicts: 0,
  unpushed: 0,
  onlyHere: [],
  remote: { name: 'origin', slug: 'me/r' },
  seen: { main: 'h1' },
  lastCommit: NOW,
  ...changes
})
const hub = (changes: Partial<HubRepo>): HubRepo => ({
  slug: 'Me/R',
  name: 'r',
  url: 'https://github.com/Me/R',
  archived: false,
  branch: 'main',
  head: 'h1',
  checks: null,
  alerts: 0,
  newestAlert: null,
  prs: [],
  commits: [],
  ...changes
})
const state = (summary: RepoSummary, repo: HubRepo | null = null) =>
  repoState({ id: 'r', name: 'r', local: summary, hub: repo }, { now: NOW, staleDays: 1 })

test('reads a status with spaces, a rename, a conflict and an untracked file', () => {
  const oid = '0'.repeat(40)
  const text = [
    `# branch.oid ${oid}`,
    '# branch.head main',
    '# branch.upstream origin/main',
    '# branch.ab +2 -3',
    `1 MM N... 100644 100644 100644 ${oid} ${oid} a file.ts`,
    `2 R. N... 100644 100644 100644 ${oid} ${oid} R100 new name.ts`,
    'old name.ts',
    `u UU N... 100644 100644 100644 100644 ${oid} ${oid} ${oid} both.ts`,
    '? un tracked.ts',
    ''
  ].join('\0')
  const status = parseStatus(text)
  expect(status).toMatchObject({ head: oid, upstream: 'origin/main', ahead: 2, behind: 3 })
  expect(status.files).toEqual([
    { path: 'a file.ts', staged: 'M', unstaged: 'M', untracked: false },
    { path: 'new name.ts', from: 'old name.ts', staged: 'R', unstaged: null, untracked: false },
    { path: 'both.ts', staged: null, unstaged: 'U', untracked: false },
    { path: 'un tracked.ts', staged: null, unstaged: 'A', untracked: true }
  ])
})

test('finds the GitHub name in every form of address, and in no other host', () => {
  for (const address of [
    'https://github.com/me/r.git',
    'https://token@github.com/me/r',
    'git@github.com:me/r.git',
    'ssh://git@github.com/me/r.git'
  ]) {
    expect(gitHubSlug(address)).toBe('me/r')
  }
  expect(gitHubSlug('https://gitlab.com/me/r.git')).toBeNull()
  expect(gitHubSlug('https://evil.com/github.com/me/r')).toBeNull()
})

test('work that exists only here is never called fine', () => {
  expect(state(local({ remote: null, changes: 48 }))).toMatchObject({
    level: 'mac',
    say: '48 changes and every commit exist only on this Mac',
    act: { need: 'publish' }
  })
  expect(state(local({ unpushed: 2 }))).toMatchObject({ level: 'mac', act: { need: 'push' } })
  expect(state(local({ onlyHere: ['old'] }))).toMatchObject({ level: 'mac' })
  // Pushing would be refused, so it is not offered.
  expect(state(local({ unpushed: 1, behind: 1 }))).toMatchObject({ act: { need: 'open' } })
  expect(state(local({}))).toMatchObject({ level: 'fine', act: null })
})

test('sees that GitHub moved although git itself says up to date', () => {
  expect(state(local({}), hub({ head: 'h2' }))).toMatchObject({
    level: 'waiting',
    act: { need: 'fetch' },
    sync: 'main moved'
  })
})

test('changes count once the last commit is old enough', () => {
  expect(state(local({ changes: 3, lastCommit: NOW - DAY / 2 })).level).toBe('fine')
  expect(state(local({ changes: 3, lastCommit: NOW - 2 * DAY })).act?.need).toBe('review')
})

test('shows a repo once, whatever the case of its name, and those only on GitHub', () => {
  const rows = joinRepos([local({})], {
    login: 'me',
    repos: [hub({}), hub({ slug: 'me/other', name: 'other' })]
  })
  expect(rows.map(({ id, local: here, hub: there }) => [id, !!here, !!there])).toEqual([
    ['/r', true, true],
    ['me/other', false, true]
  ])
})

test('lists what others did, not what the person did', () => {
  const commit = (author: string, oid: string) => ({ oid, title: oid, author, date: NOW, url: '' })
  const repos = [hub({ commits: [commit('me', 'mine'), commit('ola', 'theirs')] })]
  expect(awayEvents({ login: 'me', repos }, NOW - DAY).map(({ text }) => text)).toEqual([
    'ola pushed "theirs"'
  ])
  expect(awayEvents({ login: 'me', repos }, NOW)).toEqual([])
})

// Against the real git, because a wrong patch stages or destroys the wrong lines.
const git = (cwd: string, args: string[], input?: string): string =>
  execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], {
    cwd,
    input,
    encoding: 'utf8'
  })

function repoWith(before: string, after: string): string {
  const folder = mkdtempSync(join(tmpdir(), 'glidebox-git-'))
  git(folder, ['init', '-q'])
  writeFileSync(join(folder, 'a file.txt'), before)
  git(folder, ['add', '-A'])
  git(folder, ['commit', '-qm', 'one'])
  writeFileSync(join(folder, 'a file.txt'), after)
  return folder
}
const staged = (folder: string): string => git(folder, ['show', ':a file.txt'])

test('stages, unstages and discards exactly the chosen lines', () => {
  const before = 'a\nb\nc\nd\ne\nf\ng\nh\ni\nj\nk\nl\n'
  const after = 'a\nB\nnew\nc\nd\ne\nf\ng\nh\ni\nj\nK\nl\n'
  const folder = repoWith(before, after)
  const [file] = parseDiff(git(folder, ['diff']))
  expect(file.path).toBe('a file.txt')
  expect(file.hunks).toHaveLength(2)
  const at = (text: string): string =>
    file.hunks
      .flatMap(({ lines }, h) => lines.map((line, i) => [line, lineKey(h, i)] as const))
      .find(([line]) => line.kind !== 'same' && line.text === text)![1]

  git(folder, ['apply', '--cached', '-'], patchOf(file, new Set([at('new')]), false)!)
  expect(staged(folder)).toBe('a\nb\nnew\nc\nd\ne\nf\ng\nh\ni\nj\nk\nl\n')

  git(folder, ['add', '-A'])
  const [whole] = parseDiff(git(folder, ['diff', '--cached']))
  const second = new Set(changedLines(whole, 1))
  git(folder, ['apply', '--cached', '-R', '-'], patchOf(whole, second, true)!)
  expect(staged(folder)).toBe('a\nB\nnew\nc\nd\ne\nf\ng\nh\ni\nj\nk\nl\n')

  git(folder, ['reset', '-q'])
  git(folder, ['apply', '-R', '-'], patchOf(file, new Set([at('new')]), true)!)
  expect(readFileSync(join(folder, 'a file.txt'), 'utf8')).toBe(
    'a\nB\nc\nd\ne\nf\ng\nh\ni\nj\nK\nl\n'
  )
})

test('can take back part of a new file and stage part of a deleted one', () => {
  const folder = repoWith('a\nb\n', 'a\nb\n')
  writeFileSync(join(folder, 'new.txt'), 'one\ntwo\n')
  git(folder, ['add', '-A'])
  const [added] = parseDiff(git(folder, ['diff', '--cached']))
  git(folder, ['apply', '--cached', '-R', '-'], patchOf(added, new Set(['0:1']), true)!)
  expect(git(folder, ['show', ':new.txt'])).toBe('one\n')

  rmSync(join(folder, 'a file.txt'))
  const [deleted] = parseDiff(git(folder, ['diff', '--', 'a file.txt']))
  git(folder, ['apply', '--cached', '-'], patchOf(deleted, new Set(['0:0']), false)!)
  expect(staged(folder)).toBe('b\n')
})

test('a branch that tracks another one is not compared with it', () => {
  const text = ['# branch.head topic', '# branch.upstream origin/main', '# branch.ab +1 -3', '']
  expect(parseStatus(text.join('\0'))).toMatchObject({ ahead: 0, behind: 0 })
})

test('keeps a missing last line break missing', () => {
  const folder = repoWith('a\nb', 'a\nB')
  const [file] = parseDiff(git(folder, ['diff']))
  git(folder, ['apply', '--cached', '-'], patchOf(file, new Set(changedLines(file)), false)!)
  expect(staged(folder)).toBe('a\nB')
})

test('nothing chosen is no patch', () => {
  const folder = repoWith('a\n', 'b\n')
  const [file] = parseDiff(git(folder, ['diff']))
  expect(patchOf(file, new Set(), false)).toBeNull()
})
