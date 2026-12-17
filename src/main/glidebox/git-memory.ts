import { resolve } from 'node:path'
import { lstat, readdirWithFileTypes } from '../filesystem/asar-transparent-fs'
import { git } from './git-run'

// An open repo is read every few seconds and rarely changes in between. What only a branch, a setting or a stash can
// alter is read again when one of their files did, which a few file dates tell without starting git.

/** Also read again after this long, for what no file in the repo tells, such as the user's own git settings. */
const MAX_AGE_MS = 60_000

/** Remembers one answer for each repo, for as long as its mark stays the same. */
export function remembered<T>(): (
  repo: string,
  mark: string,
  read: () => Promise<T>
) => Promise<T> {
  const known = new Map<string, { mark: string; at: number; answer: Promise<T> }>()
  return (repo, mark, read) => {
    const last = known.get(repo)
    if (last?.mark === mark && Date.now() - last.at < MAX_AGE_MS) {
      return last.answer
    }
    const next = { mark, at: Date.now(), answer: read() }
    known.set(repo, next)
    next.answer.catch(() => {
      if (known.get(repo) === next) {
        known.delete(repo)
      }
    })
    return next.answer
  }
}

/** A file's dates and size; they change whenever git or an editor writes it. */
export const stamp = (path: string): Promise<string> =>
  lstat(path).then(
    ({ mtimeMs, ctimeMs, size, ino }) => `${mtimeMs} ${ctimeMs} ${size} ${ino}`,
    () => ''
  )

type GitFolders = { own: string; shared: string }
const rememberFolders = remembered<GitFolders>()

/** Where a repo keeps its state: a worktree has a folder of its own, and shares the branches. */
export const gitFolders = (repo: string): Promise<GitFolders> =>
  rememberFolders(repo, '', async () => {
    const answer = await git(repo, ['rev-parse', '--absolute-git-dir', '--git-common-dir'])
    const [own, shared] = answer.split('\n')
    return { own, shared: resolve(repo, shared) }
  })

/** git replaces a branch's file by renaming, so the dates of the folders tell about every branch in them. */
async function folderStamps(folder: string): Promise<string[]> {
  const [own, entries] = await Promise.all([
    stamp(folder),
    readdirWithFileTypes(folder).catch(() => [])
  ])
  const inside = await Promise.all(
    entries
      .filter((entry) => entry.isDirectory())
      .map(({ name }) => folderStamps(resolve(folder, name)))
  )
  return [`${folder} ${own}`, ...inside.flat()]
}

/** Changes whenever a branch, tag, stash, worktree or setting of the repo does. Take it before reading them. */
export async function refsMark(repo: string): Promise<string> {
  const { own, shared } = await gitFolders(repo)
  const worktrees = await readdirWithFileTypes(resolve(shared, 'worktrees')).catch(() => [])
  const files = [
    resolve(own, 'HEAD'),
    resolve(own, 'config.worktree'),
    ...['HEAD', 'config', 'packed-refs', 'reftable/tables.list', 'logs/refs/stash'].map((name) =>
      resolve(shared, name)
    ),
    ...worktrees.flatMap(({ name }) =>
      ['HEAD', 'gitdir'].map((file) => resolve(shared, 'worktrees', name, file))
    )
  ]
  const stamps = await Promise.all([
    ...files.map(async (file) => `${file} ${await stamp(file)}`),
    folderStamps(resolve(shared, 'refs'))
  ])
  return stamps.flat().join('\n')
}
