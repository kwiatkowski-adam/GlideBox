// With the real git: these are the steps that can lose work.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeEach, expect, test } from 'vitest'
import { act, undoLabel } from './git-actions'
import { details, findRepos, summaries } from './git-repos'

let repo = ''
const git = (...args: string[]): string =>
  execFileSync('git', args, { cwd: repo, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] }).trim()
const write = (name: string, text: string): void => writeFileSync(join(repo, name), text)
const read = (name: string): string => readFileSync(join(repo, name), 'utf8')
const state = (): string => git('status', '--porcelain')

beforeEach(() => {
  repo = realpathSync(mkdtempSync(join(tmpdir(), 'glidebox-repo-')))
  git('init', '-q', '-b', 'main')
  git('config', 'user.name', 'Test')
  git('config', 'user.email', 'test@example.com')
  write('kept.txt', 'one\n')
  write('gone.txt', 'delete me\n')
  git('add', '-A')
  git('commit', '-qm', 'first')
})

/** A second folder that plays GitHub. */
function addRemote(): string {
  const remote = mkdtempSync(join(tmpdir(), 'glidebox-remote-'))
  execFileSync('git', ['init', '-q', '--bare', '-b', 'main', remote])
  git('remote', 'add', 'origin', remote)
  return remote
}

test('discard can be undone: changed, new and deleted files, with odd names', async () => {
  write('kept.txt', 'changed\n')
  write('new *.txt', 'never committed\n')
  write('new other.txt', 'must stay\n')
  rmSync(join(repo, 'gone.txt'))
  const before = state()
  await act(repo, { do: 'discard', paths: ['kept.txt', 'new *.txt', 'gone.txt'] })
  expect([read('kept.txt'), read('gone.txt')]).toEqual(['one\n', 'delete me\n'])
  expect([existsSync(join(repo, 'new *.txt')), read('new other.txt')]).toEqual([
    false,
    'must stay\n'
  ])
  expect(undoLabel(repo)).toBe('discard')
  await act(repo, { do: 'undo' })
  expect(state()).toBe(before)
  expect([read('kept.txt'), read('new *.txt')]).toEqual(['changed\n', 'never committed\n'])
  expect(undoLabel(repo)).toBeNull()
})

test('discard keeps what is staged', async () => {
  write('kept.txt', 'staged\n')
  await act(repo, { do: 'stage', paths: ['kept.txt'] })
  write('kept.txt', 'later\n')
  await act(repo, { do: 'discard', paths: ['kept.txt'] })
  expect(read('kept.txt')).toBe('staged\n')
  expect(state()).toBe('M  kept.txt')
})

test('a commit can be undone until it is pushed, also the very first one', async () => {
  write('kept.txt', 'two\n')
  await act(repo, { do: 'stage', paths: ['kept.txt'] })
  await act(repo, { do: 'commit', message: 'second', amend: false })
  expect(git('log', '-1', '--format=%s')).toBe('second')
  await act(repo, { do: 'undo' })
  expect([git('log', '-1', '--format=%s'), state()]).toEqual(['first', 'M  kept.txt'])

  addRemote()
  await act(repo, { do: 'commit', message: 'second', amend: false })
  await act(repo, { do: 'push' })
  await expect(act(repo, { do: 'undo' })).rejects.toThrow('already on GitHub')
  await expect(act(repo, { do: 'commit', message: 'x', amend: true })).rejects.toThrow('GitHub')
  expect(git('log', '-1', '--format=%s')).toBe('second')
})

test('a branch made from origin/main pushes to its own name, never to main', async () => {
  const remote = addRemote()
  await act(repo, { do: 'push' })
  git('switch', '-q', '-c', 'topic', '--track', 'origin/main')
  write('kept.txt', 'topic\n')
  git('commit', '-qam', 'topic work')
  const [before] = await summaries([repo])
  expect(before).toMatchObject({ branch: 'topic', unpushed: 1, behind: 0 })
  await act(repo, { do: 'push' })
  const at = (ref: string): string =>
    execFileSync('git', ['log', '-1', '--format=%s', ref], { cwd: remote, encoding: 'utf8' }).trim()
  expect([at('main'), at('topic')]).toEqual(['first', 'topic work'])
  const [after] = await summaries([repo])
  expect(after).toMatchObject({ unpushed: 0, onlyHere: [], upstream: 'origin/topic' })
})

test('finds the branches whose commits are nowhere else', async () => {
  addRemote()
  await act(repo, { do: 'push' })
  git('branch', 'same-as-main')
  git('switch', '-q', '-c', 'only-here')
  write('kept.txt', 'x\n')
  git('commit', '-qam', 'alone')
  git('switch', '-q', 'main')
  const [found] = await summaries([repo])
  expect(found.onlyHere).toEqual(['only-here'])
})

test('a deleted branch, a deleted stash and a stash come back', async () => {
  git('branch', 'topic')
  await act(repo, { do: 'deleteBranch', branch: 'topic' })
  expect(git('branch', '--list', 'topic')).toBe('')
  await act(repo, { do: 'undo' })
  expect(git('branch', '--list', 'topic')).toContain('topic')

  write('kept.txt', 'aside\n')
  write('fresh.txt', 'aside too\n')
  await act(repo, { do: 'stash', message: 'for later' })
  expect(state()).toBe('')
  const [stash] = (await details(repo)).stashes
  expect(stash.title).toContain('for later')
  await act(repo, { do: 'dropStash', oid: stash.oid })
  await act(repo, { do: 'undo' })
  await act(repo, { do: 'undo' })
  expect([read('kept.txt'), read('fresh.txt')]).toEqual(['aside\n', 'aside too\n'])
  expect((await details(repo)).stashes).toEqual([])
})

test('refuses a name git would take for an option', async () => {
  await expect(act(repo, { do: 'createBranch', branch: '--force' })).rejects.toThrow('cannot be')
  await expect(act(repo, { do: 'publish', name: '--public' })).rejects.toThrow('letters')
})

test('reads a repo without any commit, and finds repos in a chosen folder', async () => {
  const folder = realpathSync(mkdtempSync(join(tmpdir(), 'glidebox-many-')))
  execFileSync('git', ['init', '-q', '-b', 'main', join(folder, 'empty')])
  writeFileSync(join(folder, 'empty', 'a.txt'), 'a\n')
  expect(await findRepos([], [folder])).toEqual([join(folder, 'empty')])
  const [empty] = await summaries([join(folder, 'empty')])
  expect(empty).toMatchObject({ head: null, changes: 1, remote: null })
  expect(await details(join(folder, 'empty'))).toMatchObject({ commits: [], branch: 'main' })
})
