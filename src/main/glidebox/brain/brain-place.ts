// Which project a folder belongs to: every worktree of a repo shares one; a plain folder is its own.
import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { brainSlug } from '../../../shared/glidebox/brain/brain-note'

export type BrainPlace = {
  /** The worktree or plain folder: its files are the ones an agent there sees. */
  root: string
  /** The repo all worktrees share; the same as `root` for a plain folder. */
  repo: string
  /** Names the project's folder in the Brain. */
  project: string
  name: string
  isRepo: boolean
  /** Hash of the repo's address, to know a repo that moved; never the address, which may hold a password. */
  remote: string | null
}

const hash = (text: string): string => createHash('sha256').update(text).digest('hex')

function readText(path: string): string {
  try {
    return readFileSync(path, 'utf8')
  } catch {
    return ''
  }
}

/** The path without links; as it is when it can't be followed. */
export function real(path: string): string {
  try {
    return realpathSync.native(path)
  } catch {
    return resolve(path)
  }
}

/** The shared git folder of the checkout at `root`. */
function gitFolder(root: string): string {
  const dotGit = join(root, '.git')
  const link = /^gitdir:\s*(.+)$/m.exec(readText(dotGit))?.[1]
  if (!link) {
    return dotGit
  }
  const own = resolve(root, link.trim())
  const common = readText(join(own, 'commondir')).trim()
  return common ? real(resolve(own, common)) : own
}

export function brainPlace(cwd: string): BrainPlace {
  const start = real(cwd)
  let root = start
  while (!existsSync(join(root, '.git')) && dirname(root) !== root) {
    root = dirname(root)
  }
  const isRepo = existsSync(join(root, '.git'))
  if (!isRepo) {
    root = start
  }
  const git = isRepo ? gitFolder(root) : null
  const linked = git !== null && git !== join(root, '.git') && statIsFile(join(root, '.git'))
  // A submodule's git folder has no worktree beside it, so it stays its own project.
  const repo =
    linked && !/[\\/]modules[\\/]/.test(git)
      ? basename(git) === '.git'
        ? dirname(git)
        : git
      : root
  const address = git ? /^\s*url\s*=\s*(.+)$/m.exec(readText(join(git, 'config')))?.[1] : undefined
  const name = basename(repo).replace(/\.git$/, '') || 'computer'
  return {
    root,
    repo,
    project: `${brainSlug(name).slice(0, 40)}-${hash(repo).slice(0, 10)}`,
    name,
    isRepo,
    remote: address ? hash(address.trim()) : null
  }
}

/** Every checkout of the place's project that git knows: its own, the repo and all worktrees. */
export function checkouts({ root, repo, isRepo }: BrainPlace): string[] {
  const folder = isRepo ? join(gitFolder(root), 'worktrees') : null
  let names: string[] = []
  try {
    names = folder ? readdirSync(folder) : []
  } catch {
    // A repo without worktrees.
  }
  const trees = names.flatMap((name) => {
    const dotGit = folder && readText(join(folder, name, 'gitdir')).trim()
    return dotGit ? [dirname(dotGit)] : []
  })
  return [...new Set([root, repo, ...trees])]
}

function statIsFile(path: string): boolean {
  try {
    return statSync(path).isFile()
  } catch {
    return false
  }
}
