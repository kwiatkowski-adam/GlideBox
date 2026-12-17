// With the real git: what is read from a repo, and staging some lines of a file.
import { execFileSync } from 'node:child_process'
import { mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeEach, expect, test, vi } from 'vitest'
import { changedLines, lineKey, patchOf } from '../../shared/glidebox/git-parse'
import type { DiffFile } from '../../shared/glidebox/git-tab'
import { act, undoLabel } from './git-actions'
import { details, diff, summaries } from './git-repos'

let repo = ''
const raw = (...args: string[]): string =>
  execFileSync('git', args, { cwd: repo, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] })
const git = (...args: string[]): string => raw(...args).trim()
const write = (name: string, text: string): void => writeFileSync(join(repo, name), text)
const commit = (name: string, text: string): void => {
  write(name, text)
  git('add', '-A')
  git('commit', '-qm', `${name} ${text.length}`)
}
const fileDiff = async (path: string, staged = false): Promise<DiffFile> =>
  (await diff(repo, { of: 'file', path, staged, untracked: false }))[0]

beforeEach(() => {
  repo = realpathSync(mkdtempSync(join(tmpdir(), 'glidebox-repo-')))
  git('init', '-q', '-b', 'main')
  git('config', 'user.name', 'Test')
  git('config', 'user.email', 'test@example.com')
  commit('kept.txt', 'one\n')
})

test('putting nothing aside fails, and leaves an older stash alone', async () => {
  write('kept.txt', 'old work\n')
  git('stash', 'push', '-q', '-m', 'mine')
  await expect(act(repo, { do: 'stash', message: 'x' })).rejects.toThrow('no changes')
  expect(undoLabel(repo)).toBeNull()
  expect((await details(repo)).stashes).toHaveLength(1)
})

test('a merge shows what it brought in, and a conflict its markers', async () => {
  git('switch', '-qc', 'side')
  commit('side.txt', 's\n')
  git('switch', '-q', 'main')
  commit('main.txt', 'm\n')
  git('merge', '-q', '--no-edit', 'side')
  const merged = await diff(repo, { of: 'commit', oid: git('rev-parse', 'HEAD') })
  expect(merged.map(({ path }) => path)).toEqual(['side.txt'])

  git('switch', '-q', 'side')
  commit('kept.txt', 'theirs\n')
  git('switch', '-q', 'main')
  commit('kept.txt', 'ours\n')
  expect(() => git('merge', '-q', 'side')).toThrow()
  const added = (await fileDiff('kept.txt')).hunks[0].lines.filter(({ kind }) => kind === 'add')
  expect(added.map(({ text }) => text)).toContain('theirs')
})

test("the user's own diff settings do not change the lines", async () => {
  git('config', 'diff.suppressBlankEmpty', 'true')
  git('config', 'diff.context', '0')
  git('config', 'diff.up.textconv', 'tr a-z A-Z <')
  write('.gitattributes', '*.up diff=up\n')
  commit('t.up', 'a\n\nb\nc\n')
  write('t.up', 'a\n\nb\nd\n')
  const { hunks } = await fileDiff('t.up')
  expect(hunks[0].lines.map(({ text }) => text)).toEqual(['a', '', 'b', 'c', 'd'])
})

test('two worktrees that discard at the same moment both keep a backup', async () => {
  const other = `${repo}-other`
  git('worktree', 'add', '-q', '-b', 'other', other)
  write('kept.txt', 'A\n')
  writeFileSync(join(other, 'kept.txt'), 'B\n')
  const clock = vi.spyOn(Date, 'now').mockReturnValue(1_800_000_000_000)
  await Promise.all([repo, other].map((at) => act(at, { do: 'discard', paths: ['kept.txt'] })))
  clock.mockRestore()
  expect(git('for-each-ref', 'refs/glidebox/backup/').split('\n')).toHaveLength(2)
})

test('any choice of lines is staged, unstaged and discarded exactly', async () => {
  let seed = 7
  const random = (below: number): number => {
    seed = (seed * 48_271) % 2_147_483_647
    return seed % below
  }
  const text = (): string => {
    const lines = Array.from({ length: random(7) }, () => 'abcd'[random(4)])
    return lines.join('\n') + (lines.length > 0 && random(2) ? '\n' : '')
  }
  /** The lines of the file when only the chosen changes are made, or only those are taken back. */
  const result = (file: DiffFile, chosen: Set<string>, undo: boolean): string[] =>
    file.hunks.flatMap((hunk, h) =>
      hunk.lines
        .filter(
          ({ kind }, i) =>
            kind === 'same' || (kind === 'add') !== (chosen.has(lineKey(h, i)) === undo)
        )
        .map((line) => line.text)
    )
  const lines = (content: string): string[] => content.replace(/\n$/, '').split('\n')
  for (let round = 0; round < 40; round += 1) {
    const [before, after] = [`x\n${text()}`, `x\n${text()}`]
    commit('f.txt', `${before}${round % 2 ? '' : 'z'}`)
    write('f.txt', after)
    const file = await fileDiff('f.txt')
    if (!file) {
      continue
    }
    const chosen = new Set(changedLines(file).filter(() => random(2)))
    const patch = patchOf(file, chosen, false)
    if (patch) {
      await act(repo, { do: 'stageLines', path: 'f.txt', patch })
      expect(lines(raw('show', ':f.txt')), patch).toEqual(result(file, chosen, false))
      git('reset', '-q')
    }
    const back = patchOf(file, chosen, true)
    if (back) {
      git('add', 'f.txt')
      await act(repo, { do: 'unstageLines', path: 'f.txt', patch: back })
      expect(lines(raw('show', ':f.txt')), back).toEqual(result(file, chosen, true))
    }
    git('reset', '-q', '--hard')
  }
}, 60_000)

test('remembered answers never outlive a change made elsewhere', async () => {
  const other = `${repo}-tree`
  const remote = mkdtempSync(join(tmpdir(), 'glidebox-remote-'))
  execFileSync('git', ['init', '-q', '--bare', '-b', 'main', remote])
  const steps: (() => unknown)[] = [
    () => git('branch', 'a/deep/name'),
    () => commit('kept.txt', 'two two\n'),
    () => git('remote', 'add', 'origin', remote),
    () => git('push', '-q', '-u', 'origin', 'main'),
    () => commit('kept.txt', 'three\n'),
    () => git('tag', 'v1'),
    () => git('pack-refs', '--all'),
    () => git('branch', '-D', 'a/deep/name'),
    () => git('commit', '-q', '--amend', '-m', 'another title'),
    () => git('worktree', 'add', '-q', '-b', 'tree', other),
    () => execFileSync('git', ['switch', '-q', '-c', 'tree2'], { cwd: other }),
    () => write('kept.txt', 'x1\n'),
    () => write('kept.txt', 'x1\ny\n'),
    () => git('stash', 'push', '-q', '-m', 'older'),
    () => write('kept.txt', 'x2\n'),
    () => git('stash', 'push', '-q', '-m', 'newer'),
    // The name of the newest stash stays as it is.
    () => git('stash', 'drop', '-q', 'stash@{1}'),
    () => git('switch', '-q', '--detach'),
    () => git('switch', '-q', '-c', 'fresh'),
    () => git('remote', 'remove', 'origin')
  ]
  for (const [i, step] of steps.entries()) {
    step()
    // The same repo by another path has no remembered answers.
    const alias = `${repo}-${i}`
    symlinkSync(repo, alias)
    expect(await details(repo), `step ${i}`).toEqual(await details(alias))
    const [known, read] = await summaries([repo, alias])
    expect(known, `step ${i}`).toEqual({ ...read, path: known.path, name: known.name })
    rmSync(alias)
  }
})
