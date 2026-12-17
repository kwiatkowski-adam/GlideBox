import { createHash } from 'node:crypto'
import { constants, type Stats } from 'node:fs'
import { cp, mkdir, stat, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { basename, extname, join } from 'node:path'
import { mapWithConcurrency } from '../../shared/concurrency/map-with-concurrency'
import {
  isInside,
  nameProblem,
  parentFolder,
  type FileEntry,
  type FilePlace,
  type FolderListing
} from '../../shared/glidebox/file-browser'
import { lstat, readdir, readdirWithFileTypes, rename, rm } from '../filesystem/asar-transparent-fs'

const AT_ONCE = 32
const MAX_COUNTED = 300
const MAX_KNOWN = 5000

const statOrNull = (path: string, read: (path: string) => Promise<Stats> = stat) =>
  read(path).catch(() => null)

/** Folder sizes by path; a folder's own date changes exactly when something is added or removed. */
const counts = new Map<string, { changed: number; items: number }>()

async function countItems(path: string, changed: number): Promise<number | undefined> {
  const known = counts.get(path)
  if (known?.changed === changed) {
    return known.items
  }
  const items = await readdir(path).then(
    (names) => names.filter((name) => !name.startsWith('.')).length,
    () => undefined
  )
  if (items !== undefined) {
    if (counts.size >= MAX_KNOWN) {
      counts.clear()
    }
    counts.set(path, { changed, items })
  }
  return items
}

/** Looking into these makes macOS ask for permission before the user has gone anywhere near them. */
const mayCountInside = (folder: string, home: string): boolean =>
  folder !== home && folder !== '/Volumes' && !isInside(folder, join(home, 'Library'))

export async function readFolder(folder: string, home = homedir()): Promise<FolderListing> {
  try {
    const found = await readdirWithFileTypes(folder)
    const counted = mayCountInside(folder, home) && found.length <= MAX_COUNTED
    const entries = await mapWithConcurrency(
      found,
      AT_ONCE,
      async (item): Promise<FileEntry | null> => {
        const path = join(folder, item.name)
        const own = await statOrNull(path, lstat)
        const target = own?.isSymbolicLink() ? await statOrNull(path) : own
        if (!own) {
          return null
        }
        const directory = target?.isDirectory() === true
        const { size, mtimeMs: changed } = target ?? own
        const items = directory && counted ? await countItems(path, changed) : undefined
        return {
          name: item.name,
          path,
          directory,
          link: own.isSymbolicLink(),
          size,
          changed,
          ...(items === undefined ? {} : { items })
        }
      }
    )
    return { folder, entries: entries.filter((entry) => entry !== null) }
  } catch (error) {
    const code = error instanceof Error && 'code' in error ? error.code : ''
    return {
      folder,
      entries: [],
      error:
        code === 'ENOENT'
          ? 'This folder is gone.'
          : code === 'EPERM' || code === 'EACCES'
            ? 'macOS does not let GlideBox look into this folder.'
            : `This folder cannot be opened. ${error instanceof Error ? error.message : ''}`
    }
  }
}

export const listingMark = (listing: FolderListing): string =>
  createHash('md5').update(JSON.stringify(listing)).digest('base64')

/** The folder to show for a path, and the file in it; climbs to the nearest folder that still exists. */
export async function findFolder(path: string): Promise<{ folder: string; file?: string }> {
  const clean = path.replace(/(.)\/+$/, '$1')
  const found = await statOrNull(clean)
  if (found?.isDirectory()) {
    return { folder: clean }
  }
  if (found) {
    return { folder: parentFolder(clean), file: clean }
  }
  return clean === '/'
    ? { folder: '/' }
    : { folder: (await findFolder(parentFolder(clean))).folder }
}

export async function listPlaces(home = homedir()): Promise<FilePlace[]> {
  const folders = ['Desktop', 'Documents', 'Downloads', 'Pictures', 'Movies']
  const disks = await readdir('/Volumes').catch((): string[] => [])
  const exist = await Promise.all(
    folders.map(async (name) => (await statOrNull(join(home, name)))?.isDirectory() === true)
  )
  return [
    { name: 'Home', path: home, kind: 'home' },
    ...folders
      .filter((_name, i) => exist[i])
      .map((name): FilePlace => ({ name, path: join(home, name), kind: 'folder' })),
    ...disks
      .filter((name) => !name.startsWith('.'))
      .map((name): FilePlace => ({ name, path: join('/Volumes', name), kind: 'disk' }))
  ]
}

function checkName(name: string): void {
  const problem = nameProblem(name)
  if (problem) {
    throw new Error(problem)
  }
}

export async function createEntry(
  folder: string,
  name: string,
  directory: boolean
): Promise<string> {
  checkName(name)
  const path = join(folder, name)
  if (await statOrNull(path, lstat)) {
    throw new Error(`"${name}" already exists here.`)
  }
  await (directory ? mkdir(path) : writeFile(path, '', { flag: 'wx' }))
  return path
}

export async function renameEntry(path: string, name: string): Promise<string> {
  checkName(name)
  const target = join(parentFolder(path), name)
  if (target === path) {
    return path
  }
  const [from, taken] = await Promise.all([lstat(path), statOrNull(target, lstat)])
  // Changing only upper and lower case finds the same file again.
  if (taken && taken.ino !== from.ino) {
    throw new Error(`"${name}" already exists here.`)
  }
  await rename(path, target)
  return target
}

/** "photo.png", then "photo copy.png", "photo copy 2.png", as in Finder. */
async function freePath(folder: string, name: string, directory: boolean): Promise<string> {
  const end = directory ? '' : extname(name)
  const stem = name.slice(0, name.length - end.length)
  for (let i = 0; ; i++) {
    const path = join(folder, i === 0 ? name : `${stem} copy${i === 1 ? '' : ` ${i}`}${end}`)
    if (!(await statOrNull(path, lstat))) {
      return path
    }
  }
}

const copyTo = (from: string, to: string): Promise<void> =>
  cp(from, to, {
    recursive: true,
    errorOnExist: true,
    force: false,
    preserveTimestamps: true,
    verbatimSymlinks: true,
    // Copies on the same disk share their data until one of them changes, so they are instant.
    mode: constants.COPYFILE_FICLONE
  })

/** Copies or moves into a folder and never replaces anything; answers with the new paths. */
export async function transferEntries(
  paths: readonly string[],
  folder: string,
  move: boolean
): Promise<string[]> {
  const done: string[] = []
  for (const path of paths) {
    const name = basename(path)
    const from = await lstat(path)
    if (from.isDirectory() && isInside(folder, path)) {
      throw new Error(`"${name}" cannot go into itself.`)
    }
    if (!move) {
      const target = await freePath(folder, name, from.isDirectory())
      await copyTo(path, target)
      done.push(target)
      continue
    }
    const target = join(folder, name)
    if (target === path) {
      continue
    }
    if (await statOrNull(target, lstat)) {
      throw new Error(`"${name}" already exists in "${basename(folder)}".`)
    }
    try {
      await rename(path, target)
    } catch (error) {
      if (!(error instanceof Error && 'code' in error && error.code === 'EXDEV')) {
        throw error
      }
      await copyTo(path, target)
      await rm(path, { recursive: true })
    }
    done.push(target)
  }
  return done
}
