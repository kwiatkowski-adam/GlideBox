import { join } from 'node:path'
import { parseStatus } from '../../shared/glidebox/git-parse'
import type { GitAction, GitFile } from '../../shared/glidebox/git-tab'
import { ghExecFileAsync } from '../git/command-runner/hosted-cli/gh-exec-file'
import { bringBack, keepCommit, keepFiles } from './git-backup'
import { remoteOf } from './git-repos'
import { rm } from '../filesystem/asar-transparent-fs'
import { failureText, git, inTurns, plainError } from './git-run'

const NETWORK_MS = 10 * 60_000
const FROM_STDIN = ['--pathspec-from-file=-', '--pathspec-file-nul']

type Undo = { label: string; run: () => Promise<unknown> }
const undos = new Map<string, Undo[]>()
export const undoLabel = (repo: string): string | null => undos.get(repo)?.at(-1)?.label ?? null
const canUndo = (repo: string, label: string, run: Undo['run']): void => {
  undos.set(repo, [...(undos.get(repo) ?? []), { label, run }].slice(-20))
}

const status = async (repo: string) =>
  parseStatus(
    await git(repo, ['status', '--porcelain=v2', '--branch', '-z', '--untracked-files=all'])
  )

/** A name git cannot take for an option or a pattern. */
async function branchName(repo: string, name: string): Promise<string> {
  const good =
    !name.startsWith('-') &&
    (await git(repo, ['check-ref-format', `refs/heads/${name}`]).then(
      () => true,
      () => false
    ))
  if (!good) {
    throw new Error(`"${name}" cannot be the name of a branch.`)
  }
  return name
}

async function commitOf(repo: string, name: string): Promise<string> {
  return (await git(repo, ['rev-parse', '--verify', '--end-of-options', `${name}^{commit}`])).trim()
}

async function discard(repo: string, wanted: readonly string[]): Promise<void> {
  const names = new Set(wanted)
  const files = (await status(repo)).files.filter((file) => names.has(file.path) && file.unstaged)
  if (files.some(({ unstaged }) => unstaged === 'U')) {
    throw new Error('A file in conflict cannot be discarded. Resolve it, or stop the merge.')
  }
  const nested = files.find(({ path }) => path.endsWith('/'))
  if (nested) {
    throw new Error(`${nested.path} is a repo of its own. Delete it in the file browser.`)
  }
  if (files.length === 0) {
    return
  }
  const paths = files.map(({ path }) => path)
  const backup = await keepFiles(repo, paths)
  const pick = (untracked: boolean): string[] =>
    files.filter((file: GitFile) => file.untracked === untracked).map(({ path }) => path)
  const tracked = pick(false)
  canUndo(repo, 'discard', () => bringBack(repo, backup, paths))
  if (tracked.length > 0) {
    await git(repo, ['restore', '--worktree', ...FROM_STDIN], { stdin: tracked.join('\0') })
  }
  await inTurns(pick(true), 32, (path) => rm(join(repo, path), { force: true }))
}

async function commit(repo: string, message: string, amend: boolean): Promise<void> {
  const before = (await status(repo)).head
  const args = ['commit', '--quiet', '--file=-', ...(amend ? ['--amend'] : [])]
  if (amend && before) {
    await refuseIfPushed(repo, 'changed')
    await keepCommit(repo, before)
  }
  await git(repo, args, { stdin: message })
  const made = await commitOf(repo, 'HEAD')
  canUndo(repo, amend ? 'amend' : 'commit', async () => {
    if ((await commitOf(repo, 'HEAD')) !== made) {
      throw new Error('There are newer commits on top of it.')
    }
    await refuseIfPushed(repo, 'undone')
    await keepCommit(repo, made)
    // The files stay as they are, and stay staged.
    await git(repo, before ? ['reset', '--soft', before] : ['update-ref', '-d', 'HEAD'])
  })
}

async function refuseIfPushed(repo: string, what: string): Promise<void> {
  const alone = await git(repo, [
    'rev-list',
    '--count',
    '--max-count=1',
    'HEAD',
    '--not',
    '--remotes'
  ])
  if (Number(alone) === 0) {
    throw new Error(`The last commit is already on GitHub, so it cannot be ${what} here.`)
  }
}

async function push(repo: string, branch: string | null): Promise<void> {
  if (!branch) {
    throw new Error('No branch is checked out, so there is nothing to push.')
  }
  const remote = await remoteOf(repo, null)
  if (!remote) {
    throw new Error('This repo is not on GitHub yet.')
  }
  const upstream = await git(repo, [
    'for-each-ref',
    '--format=%(upstream:remotename)%00%(upstream:lstrip=3)',
    `refs/heads/${branch}`
  ])
  const [own, name] = upstream.trim().split('\0')
  // Always to the branch of the same name: one that tracks main must never end up pushing to main.
  const known = name === branch && own
  const ref = `refs/heads/${branch}:refs/heads/${branch}`
  await git(repo, ['push', ...(known ? [] : ['--set-upstream']), known || remote.name, ref], {
    timeout: NETWORK_MS
  })
}

export async function fetchRepo(repo: string): Promise<void> {
  const remote = await remoteOf(repo, (await status(repo)).upstream)
  if (remote) {
    await git(repo, ['fetch', '--quiet', remote.name], { timeout: 120_000 })
  }
}

async function switchTo(repo: string, branch: string): Promise<void> {
  const before = (await status(repo)).branch
  await branchName(repo, branch)
  const local = await git(repo, ['for-each-ref', `refs/heads/${branch}`])
  await git(repo, ['switch', ...(local ? [] : ['--track']), branch])
  if (before) {
    canUndo(repo, 'switch', () => git(repo, ['switch', before]))
  }
}

async function takeStash(repo: string, oid: string, put: boolean): Promise<void> {
  const list = (await git(repo, ['stash', 'list', '--format=%gd%x00%H%x00%gs'])).split('\n')
  const [ref, , title] = list.map((line) => line.split('\0')).find(([, id]) => id === oid) ?? []
  if (!ref) {
    throw new Error('That stash is gone.')
  }
  if (put) {
    // Fails, and leaves the stash where it is, when it does not fit on the changes here now.
    await git(repo, ['stash', 'apply', '--quiet', oid])
  }
  await keepCommit(repo, oid)
  await git(repo, ['stash', 'drop', '--quiet', ref])
  if (!put) {
    canUndo(repo, 'delete stash', () => git(repo, ['stash', 'store', '--message', title, oid]))
  }
}

async function perform(repo: string, action: GitAction): Promise<void> {
  switch (action.do) {
    case 'stage':
      await git(repo, ['add', '--all', ...FROM_STDIN], { stdin: action.paths.join('\0') })
      return
    case 'unstage':
      await git(repo, ['reset', '--quiet', ...FROM_STDIN], { stdin: action.paths.join('\0') })
      return
    case 'discard':
      return discard(repo, action.paths)
    case 'stageLines':
    case 'unstageLines':
      await git(
        repo,
        ['apply', '--cached', ...(action.do === 'unstageLines' ? ['--reverse'] : []), '-'],
        { stdin: action.patch }
      )
      return
    case 'discardLines': {
      const { path } = action
      const backup = await keepFiles(repo, [path])
      await git(repo, ['apply', '--reverse', '--whitespace=nowarn', '-'], { stdin: action.patch })
      canUndo(repo, 'discard', () => bringBack(repo, backup, [path]))
      return
    }
    case 'commit':
      return commit(repo, action.message, action.amend)
    case 'push':
      return push(repo, (await status(repo)).branch)
    case 'pushBranch':
      return push(repo, await branchName(repo, action.branch))
    case 'fetch':
      return fetchRepo(repo)
    case 'pull':
      await fetchRepo(repo)
      await git(repo, ['merge', '--ff-only', '--quiet', '@{upstream}'])
      return
    case 'switch':
      return switchTo(repo, action.branch)
    case 'createBranch':
      await git(repo, ['switch', '--create', await branchName(repo, action.branch)])
      return
    case 'deleteBranch': {
      const name = await branchName(repo, action.branch)
      const oid = await commitOf(repo, `refs/heads/${name}`)
      await keepCommit(repo, oid)
      await git(repo, ['branch', '-D', name])
      canUndo(repo, 'delete branch', () => git(repo, ['branch', name, oid]))
      return
    }
    case 'stash': {
      const newest = (): Promise<string> =>
        git(repo, ['for-each-ref', '--format=%(objectname)', 'refs/stash'])
      const before = await newest()
      const message = action.message || 'Changes put aside in GlideBox'
      await git(repo, ['stash', 'push', '--quiet', '--include-untracked', '--message', message])
      const oid = (await newest()).trim()
      // git calls it a success when there was nothing to put aside; the newest stash is an older one then.
      if (oid === before.trim()) {
        throw new Error('There are no changes to put aside.')
      }
      canUndo(repo, 'stash', () => takeStash(repo, oid, true))
      return
    }
    case 'applyStash':
      return takeStash(repo, action.oid, true)
    case 'dropStash':
      return takeStash(repo, action.oid, false)
    case 'stop': {
      const { files } = await status(repo)
      const paths = files.map(({ path }) => path).filter((path) => !path.endsWith('/'))
      const backup = await keepFiles(repo, paths)
      await git(repo, [action.operation, '--abort'])
      canUndo(repo, 'stop', () => bringBack(repo, backup, paths))
      return
    }
    case 'publish': {
      const name = /^[\w.-]+$/.test(action.name) && !action.name.startsWith('-') ? action.name : ''
      if (!name) {
        throw new Error('Use only letters, numbers, dots and dashes in the name.')
      }
      const args = ['repo', 'create', name, '--private', '--source=.', '--remote=origin', '--push']
      await ghExecFileAsync(args, { cwd: repo, timeout: NETWORK_MS })
      return
    }
    case 'undo': {
      const list = undos.get(repo) ?? []
      await list.at(-1)?.run()
      undos.set(repo, list.slice(0, -1))
    }
  }
}

const busy = new Map<string, Promise<unknown>>()

/** One thing at a time in each repo, since git refuses two at once. Failures become a plain sentence. */
export function act(repo: string, action: GitAction): Promise<void> {
  const before = busy.get(repo) ?? Promise.resolve()
  const mine = before
    .catch(() => {})
    .then(() => perform(repo, action))
    .catch((error) => {
      const said = plainError(error)
      throw new Error(
        /non-fast-forward|fetch first/.test(failureText(error, 'stderr'))
          ? 'GitHub has commits that are not on this Mac. Pull them first.'
          : /not possible to fast-forward|diverging/i.test(said)
            ? 'This branch and GitHub have both moved on, so a plain pull does not work. Sort it out with Claude, or merge in a terminal.'
            : said
      )
    })
  busy.set(repo, mine)
  return mine
}

/** Copies a repo from GitHub into `parent` and answers with its folder. */
export async function clone(slug: string, parent: string): Promise<string> {
  if (!/^[\w.-]+\/[\w.-]+$/.test(slug) || slug.startsWith('-')) {
    throw new Error('That is not the name of a GitHub repo.')
  }
  const folder = join(parent, slug.split('/')[1])
  try {
    await ghExecFileAsync(['repo', 'clone', slug, folder], { cwd: parent, timeout: NETWORK_MS })
  } catch (error) {
    throw new Error(plainError(error))
  }
  return folder
}
