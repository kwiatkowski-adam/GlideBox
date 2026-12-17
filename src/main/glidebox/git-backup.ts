import { randomUUID } from 'node:crypto'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { lstat, rm } from '../filesystem/asar-transparent-fs'
import { git, inTurns } from './git-run'

// Work that is about to be thrown away is first kept under a name of its own in the repo. No branch, push or
// "git gc" touches those, and they go after a month.
const KEPT = 'refs/glidebox/backup/'
const KEEP_MS = 30 * 86_400_000
const IDENTITY = ['-c', 'user.name=GlideBox', '-c', 'user.email=backup@glidebox.invalid']
/** File names on stdin, so any number of them fits. */
const FROM_STDIN = ['--pathspec-from-file=-', '--pathspec-file-nul']

export async function keepCommit(repo: string, oid: string): Promise<void> {
  const now = Date.now()
  const old = (await git(repo, ['for-each-ref', '--format=%(refname)', KEPT]))
    .split('\n')
    .filter((name) => name && now - Number.parseInt(name.slice(KEPT.length), 10) > KEEP_MS)
  // Worktrees share these names, so two backups made at the same moment must not get the same one.
  const changes = [`create ${KEPT}${now}-${oid} ${oid}`, ...old.map((name) => `delete ${name}`)]
  await git(repo, ['update-ref', '--stdin'], { stdin: `${changes.join('\n')}\n` })
}

/** Keeps these files as they are now. Answers with the backup, which has only the files that exist. */
export async function keepFiles(repo: string, paths: readonly string[]): Promise<string> {
  const found = await inTurns(paths, 32, (path) => lstat(join(repo, path)).catch(() => null))
  const present = paths.filter((_path, i) => found[i])
  const index = join(tmpdir(), `glidebox-index-${randomUUID()}`)
  try {
    const env = { ...process.env, GIT_INDEX_FILE: index }
    await (present.length > 0
      ? git(repo, ['add', '--force', ...FROM_STDIN], { env, stdin: present.join('\0') })
      : git(repo, ['read-tree', '--empty'], { env }))
    const tree = (await git(repo, ['write-tree'], { env })).trim()
    const made = await git(repo, [...IDENTITY, 'commit-tree', tree, '-m', 'GlideBox backup'])
    await keepCommit(repo, made.trim())
    return made.trim()
  } finally {
    await rm(index, { force: true })
  }
}

/** Puts files back as a backup has them; what they are now is kept first. */
export async function bringBack(
  repo: string,
  backup: string,
  paths: readonly string[]
): Promise<void> {
  await keepFiles(repo, paths)
  const kept = new Set(
    (await git(repo, ['ls-tree', '-r', '-z', '--name-only', '--full-tree', backup])).split('\0')
  )
  const back = paths.filter((path) => kept.has(path))
  if (back.length > 0) {
    await git(repo, ['restore', `--source=${backup}`, '--worktree', ...FROM_STDIN], {
      stdin: back.join('\0')
    })
  }
  // A file that was already deleted then is deleted again.
  for (const path of paths.filter((name) => !kept.has(name))) {
    await rm(join(repo, path), { force: true })
  }
}
