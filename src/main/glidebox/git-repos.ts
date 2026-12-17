import { access, readdir, stat } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { gitHubSlug, parseDiff, parseStatus } from '../../shared/glidebox/git-parse'
import type {
  DiffFile,
  DiffRequest,
  GitOperation,
  RepoDetails,
  RepoSummary
} from '../../shared/glidebox/git-tab'
import { failureText, git, inTurns, plainError } from './git-run'

const exists = (path: string): Promise<boolean> =>
  access(path).then(
    () => true,
    () => false
  )

/** The repos among these folders; a chosen folder that is none itself counts the ones directly in it. */
export async function findRepos(
  projects: readonly string[],
  folders: readonly string[]
): Promise<string[]> {
  const found = await inTurns(projects, 8, async (path) =>
    (await exists(join(path, '.git'))) ? [path] : []
  )
  const inside = await inTurns(folders, 4, async (folder) => {
    const own = (await exists(join(folder, '.git'))) ? [folder] : []
    const names = await readdir(folder, { withFileTypes: true }).catch(() => [])
    const paths = names.filter((entry) => entry.isDirectory()).map(({ name }) => join(folder, name))
    const repos = await inTurns(paths, 8, async (path) => {
      // A file there instead of a folder is a worktree or a submodule of a repo found elsewhere.
      const at = await stat(join(path, '.git')).catch(() => null)
      return at?.isDirectory() ? [path] : []
    })
    return [...own, ...repos.flat()]
  })
  return [...new Set([...found, ...inside].flat())]
}

const STATUS = ['status', '--porcelain=v2', '--branch', '-z', '--untracked-files=all']

type Remote = { name: string; slug: string | null }

/** Where pushes go: the remote the branch already uses, else origin, else the first. */
export async function remoteOf(repo: string, upstream: string | null): Promise<Remote | null> {
  const remotes = (await git(repo, ['remote', '-v']))
    .split('\n')
    .filter((line) => line.endsWith(' (push)'))
    .map((line) => {
      const [name, address] = line.slice(0, -' (push)'.length).split('\t')
      return { name, slug: gitHubSlug(address ?? '') }
    })
  return (
    remotes.find(({ name }) => upstream?.startsWith(`${name}/`)) ??
    remotes.find(({ name }) => name === 'origin') ??
    remotes[0] ??
    null
  )
}

async function summary(path: string): Promise<RepoSummary> {
  const { files, ...status } = parseStatus(await git(path, STATUS))
  const [remote, refs] = await Promise.all([
    remoteOf(path, status.upstream),
    git(path, [
      'for-each-ref',
      '--format=%(refname)%00%(objectname)%00%(committerdate:unix)',
      'refs/heads',
      'refs/remotes'
    ])
  ])
  const rows = refs
    .split('\n')
    .filter(Boolean)
    .map((line) => line.split('\0'))
  const onRemotes = new Set(
    rows.filter(([name]) => name.startsWith('refs/remotes/')).map(([, oid]) => oid)
  )
  const heads = rows.filter(([name]) => name.startsWith('refs/heads/'))
  const prefix = `refs/remotes/${remote?.name}/`
  // Every branch ends at a commit some remote has: nothing here can be missing there.
  const allThere = onRemotes.has(status.head ?? '') && heads.every(([, oid]) => onRemotes.has(oid))
  const [unpushed, only] =
    !remote || !status.head || allThere
      ? [0, '']
      : await Promise.all([
          git(path, ['rev-list', '--count', 'HEAD', '--not', '--remotes']).then(Number),
          git(path, ['log', '--source', '--format=%S', '--branches', '--not', 'HEAD', '--remotes'])
        ])
  const date = heads.find(([, oid]) => oid === status.head)?.[2]
  return {
    ...status,
    path,
    name: basename(path),
    changes: files.length,
    conflicts: files.filter(({ unstaged }) => unstaged === 'U').length,
    unpushed,
    onlyHere: [...new Set(only.split('\n').filter(Boolean))].map((ref) =>
      ref.replace(/^refs\/heads\//, '')
    ),
    remote,
    seen: Object.fromEntries(
      rows
        .filter(([name]) => name.startsWith(prefix))
        .map(([name, oid]) => [name.slice(prefix.length), oid])
    ),
    lastCommit: date ? Number(date) * 1000 : null
  }
}

export const summaries = (paths: readonly string[]): Promise<RepoSummary[]> =>
  inTurns(paths, 6, (path) =>
    summary(path).catch((error) => ({
      path,
      name: basename(path),
      branch: null,
      head: null,
      upstream: null,
      ahead: 0,
      behind: 0,
      changes: 0,
      conflicts: 0,
      unpushed: 0,
      onlyHere: [],
      remote: null,
      seen: {},
      lastCommit: null,
      error: plainError(error)
    }))
  )

// ---- One repo

const OPERATIONS: readonly [string, GitOperation][] = [
  ['MERGE_HEAD', 'merge'],
  ['rebase-merge', 'rebase'],
  ['rebase-apply', 'rebase'],
  ['CHERRY_PICK_HEAD', 'cherry-pick'],
  ['REVERT_HEAD', 'revert']
]

async function operationIn(repo: string): Promise<GitOperation | null> {
  const folder = (await git(repo, ['rev-parse', '--absolute-git-dir'])).trim()
  for (const [name, operation] of OPERATIONS) {
    if (await exists(join(folder, name))) {
      return operation
    }
  }
  return null
}

const COMMITS = 60
const fields = (text: string): string[][] =>
  text
    .split('\n')
    .filter(Boolean)
    .map((line) => line.split('\0'))

/** Added and removed lines by file, from `--numstat -z`. */
function counts(text: string): Map<string, [number, number]> {
  const found = new Map<string, [number, number]>()
  const records = text.split('\0')
  for (let i = 0; i < records.length; i += 1) {
    const [added, removed, path] = records[i].split('\t')
    if (removed === undefined) {
      continue
    }
    // A renamed file has no name here; the old and the new one follow.
    const name = path === '' ? records[(i += 2)] : path
    found.set(name, [Number(added) || 0, Number(removed) || 0])
  }
  return found
}

export async function details(repo: string): Promise<Omit<RepoDetails, 'undo'>> {
  const status = parseStatus(await git(repo, STATUS))
  const history = status.head !== null
  const ask = (wanted: boolean, args: string[]): Promise<string> =>
    wanted ? git(repo, args) : Promise.resolve('')
  const [numbers, log, local, heads, remotes, stashes, tags, worktrees, operation] =
    await Promise.all([
      ask(history, ['diff', '--no-ext-diff', '--numstat', '-z', '-M', 'HEAD']),
      ask(history, ['log', `-${COMMITS}`, '--format=%H%x00%s%x00%an%x00%ct%x00%D']),
      ask(history, ['rev-list', `--max-count=${COMMITS}`, 'HEAD', '--not', '--remotes']),
      git(repo, [
        'for-each-ref',
        '--sort=-committerdate',
        '--format=%(refname:short)%00%(HEAD)%00%(upstream:short)%00%(upstream:track,nobracket)%00%(committerdate:unix)',
        'refs/heads'
      ]),
      git(repo, ['for-each-ref', '--format=%(refname:lstrip=2)%00%(symref)', 'refs/remotes']),
      ask(history, ['stash', 'list', '--format=%gd%x00%H%x00%gs%x00%ct']),
      git(repo, [
        'for-each-ref',
        '--count=100',
        '--sort=-creatordate',
        '--format=%(refname:short)%00%(creatordate:unix)',
        'refs/tags'
      ]),
      git(repo, ['worktree', 'list', '--porcelain']),
      operationIn(repo)
    ])
  const lines = counts(numbers)
  const onlyHere = new Set(local.split('\n'))
  return {
    ...status,
    files: status.files.map((file) => {
      const [added, removed] = lines.get(file.path) ?? [0, 0]
      return { ...file, added, removed }
    }),
    commits: fields(log).map(([oid, title, author, date, refs]) => ({
      oid,
      title,
      author,
      date: Number(date) * 1000,
      refs: refs ? refs.split(', ') : [],
      local: onlyHere.has(oid)
    })),
    branches: fields(heads).map(([name, head, upstream, track, date]) => ({
      name,
      current: head === '*',
      upstream: upstream || null,
      ahead: Number(/ahead (\d+)/.exec(track)?.[1] ?? 0),
      behind: Number(/behind (\d+)/.exec(track)?.[1] ?? 0),
      gone: track === 'gone',
      date: Number(date) * 1000
    })),
    remoteBranches: fields(remotes)
      .filter(([, points]) => !points)
      .map(([name]) => name),
    stashes: fields(stashes).map(([ref, oid, title, date]) => ({
      ref,
      oid,
      title,
      date: Number(date) * 1000
    })),
    tags: fields(tags).map(([name, date]) => ({ name, date: Number(date) * 1000 })),
    worktrees: worktrees
      .split('\n\n')
      .filter(Boolean)
      .map((block) => ({
        path: /^worktree (.*)$/m.exec(block)?.[1] ?? '',
        branch: /^branch refs\/heads\/(.*)$/m.exec(block)?.[1] ?? null
      })),
    operation
  }
}

const DIFF = ['--no-ext-diff', '--no-color', '--src-prefix=a/', '--dst-prefix=b/']

export async function diff(repo: string, request: DiffRequest): Promise<DiffFile[]> {
  if (request.of === 'commit') {
    return parseDiff(await git(repo, ['show', '--format=', '-M', ...DIFF, request.oid]))
  }
  const { path, staged, untracked } = request
  if (!untracked) {
    const side = staged ? ['--cached'] : []
    return parseDiff(await git(repo, ['diff', ...side, ...DIFF, '--', path]))
  }
  try {
    return parseDiff(await git(repo, ['diff', '--no-index', ...DIFF, '--', '/dev/null', path]))
  } catch (error) {
    // git answers "they differ" with a failure here.
    const stdout = failureText(error, 'stdout')
    if (stdout) {
      return parseDiff(stdout)
    }
    throw error
  }
}
