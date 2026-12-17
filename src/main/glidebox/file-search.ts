import { realpath, stat } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { runProcess } from '@orca/process-host'
import { mapWithConcurrency } from '../../shared/concurrency/map-with-concurrency'
import {
  fileName,
  foldersBetween,
  isHidden,
  isInside,
  joinPath,
  nameRank,
  searchWords,
  type FileEntry
} from '../../shared/glidebox/file-browser'
import { lstat } from '../filesystem/asar-transparent-fs'

// Finds files by name below a folder in the index macOS keeps for Spotlight, so GlideBox builds and updates none.

/** `quick` finds names with a word that starts like the search, in a tenth of the time of `full`. */
export type SearchPass = 'quick' | 'full'

const MAX_SHOWN = 300
const MAX_OUTPUT_BYTES = 1024 * 1024
const INDEX_TIMEOUT_MS = 10_000
const WALK_TIMEOUT_MS = 4000
const AT_ONCE = 32

/** The names Spotlight is asked for: every word has to be in them, whatever its case or accents. */
export function indexQuery(words: readonly string[], pass: SearchPass): string {
  return words
    .map((word) => {
      const text = word.replace(/["\\*?]/g, '\\$&')
      return pass === 'quick' ? `kMDItemFSName == "${text}*"cdw` : `kMDItemFSName == "*${text}*"cd`
    })
    .join(' && ')
}

/** The best of the found paths: names that match closest first, then the ones nearest to the folder. */
export function bestPaths(
  paths: readonly string[],
  folder: string,
  words: readonly string[],
  options: { hidden: boolean; home: string }
): string[] {
  const library = join(options.home, 'Library')
  const start = folder === '/' ? 1 : folder.length + 1
  return paths
    .flatMap((path) => {
      const below = path.slice(start)
      const steps = below.split('/')
      const left =
        !isInside(path, folder) ||
        // The folder's own entries are already in the list.
        steps.length < 2 ||
        (!options.hidden && steps.some(isHidden)) ||
        // Other apps' data: macOS would ask for permission, and Finder leaves it out too.
        (isInside(path, library) && !isInside(folder, library))
      return left
        ? []
        : [
            {
              path,
              // Installed packages are many and rarely meant, so they come last.
              rank: nameRank(fileName(path), words) + (steps.includes('node_modules') ? 10 : 0),
              depth: steps.length,
              below
            }
          ]
    })
    .sort((a, b) => a.rank - b.rank || a.depth - b.depth || (a.below < b.below ? -1 : 1))
    .slice(0, MAX_SHOWN)
    .map(({ path }) => path)
}

async function run(program: string, args: string[], timeoutMs: number, signal: AbortSignal) {
  const { stdout, stdoutTruncated } = await runProcess({
    program,
    args,
    timeoutMs,
    signal,
    maxOutputBytes: MAX_OUTPUT_BYTES,
    killOnOutputLimit: true
  })
  const paths = stdout.split('\0').filter(Boolean)
  // The last one was cut off in the middle.
  return stdoutTruncated ? paths.slice(0, -1) : paths
}

/** Spotlight leaves out hidden folders, node_modules and some disks; those are looked through directly. */
const mayWalk = (folder: string, home: string): boolean =>
  // Walking through these makes macOS ask for permission for folders the user did not go to.
  !isInside(home, folder) && folder !== '/Volumes' && !isInside(folder, join(home, 'Library'))

const walk = (folder: string, words: readonly string[], signal: AbortSignal): Promise<string[]> =>
  run(
    '/usr/bin/find',
    [
      folder,
      '-mindepth',
      '2',
      ...words.flatMap((word) => ['-iname', `*${word.replace(/[[\]\\*?]/g, '\\$&')}*`]),
      '-print0'
    ],
    WALK_TIMEOUT_MS,
    signal
  )

async function entryAt(path: string, shownAs: string, folder: string): Promise<FileEntry | null> {
  const own = await lstat(path).catch(() => null)
  if (!own) {
    // The index hears of a deleted file a moment later.
    return null
  }
  const link = own.isSymbolicLink()
  const target = (link ? await stat(path).catch(() => null) : own) ?? own
  return {
    name: fileName(shownAs),
    path: shownAs,
    directory: target.isDirectory(),
    link,
    size: target.size,
    changed: target.mtimeMs,
    below: foldersBetween(shownAs, folder)
  }
}

/** What is below `folder` by name, best match first. The folder's own entries are not among it. */
export async function searchFiles(
  folder: string,
  query: string,
  options: { pass: SearchPass; hidden: boolean; signal: AbortSignal; home?: string }
): Promise<FileEntry[]> {
  const { pass, hidden, signal, home = homedir() } = options
  const words = searchWords(query.replaceAll('\0', ''))
  if (words.length === 0) {
    return []
  }
  // The index knows a folder by its real path only.
  const real = await realpath(folder)
  const best = (paths: readonly string[]): string[] =>
    bestPaths(paths, real, words, { hidden, home })
  let found =
    process.platform === 'darwin'
      ? best(
          await run(
            '/usr/bin/mdfind',
            ['-0', '-onlyin', real, indexQuery(words, pass)],
            INDEX_TIMEOUT_MS,
            signal
          )
        )
      : []
  if (pass === 'full' && found.length === 0 && mayWalk(real, home) && !signal.aborted) {
    found = best(await walk(real, words, signal))
  }
  const entries = await mapWithConcurrency(found, AT_ONCE, (path) =>
    entryAt(path, joinPath(folder, path.slice(real === '/' ? 1 : real.length + 1)), folder)
  )
  return entries.filter((entry) => entry !== null)
}
