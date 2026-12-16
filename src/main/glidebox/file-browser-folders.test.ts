import { mkdir, mkdtemp, readFile, realpath, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import {
  createEntry,
  findFolder,
  listingMark,
  readFolder,
  renameEntry,
  transferEntries
} from './file-browser-folders'

let root: string
beforeEach(async () => {
  root = await realpath(await mkdtemp(join(tmpdir(), 'glidebox folders ')))
  await mkdir(join(root, 'sub'))
  await writeFile(join(root, 'sub', 'inner.txt'), 'inner')
  await writeFile(join(root, 'a.txt'), 'one')
})
afterEach(() => rm(root, { recursive: true, force: true }))

it('reads a folder with sizes, counts and links', async () => {
  await symlink(join(root, 'sub'), join(root, 'link'))
  await symlink(join(root, 'gone'), join(root, 'broken'))
  const { entries, error } = await readFolder(root)
  expect(error).toBeUndefined()
  const by = Object.fromEntries(entries.map((entry) => [entry.name, entry]))
  expect(by['a.txt']).toMatchObject({ directory: false, link: false, size: 3 })
  expect(by.sub).toMatchObject({ directory: true, items: 1 })
  expect(by.link).toMatchObject({ directory: true, link: true })
  expect(by.broken).toMatchObject({ directory: false, link: true })
  // Never looks inside the folders of the home folder, which would make macOS ask for permission.
  expect((await readFolder(root, root)).entries.every((e) => e.items === undefined)).toBe(true)
  expect((await readFolder(join(root, 'gone'))).error).toBe('This folder is gone.')
})

it('notices every kind of change', async () => {
  const before = listingMark(await readFolder(root))
  expect(listingMark(await readFolder(root))).toBe(before)
  await writeFile(join(root, 'a.txt'), 'longer')
  const after = listingMark(await readFolder(root))
  expect(after).not.toBe(before)
  await writeFile(join(root, 'sub', 'second.txt'), '')
  expect(listingMark(await readFolder(root))).not.toBe(after)
})

it('finds the folder of a file and climbs out of missing ones', async () => {
  expect(await findFolder(`${root}/`)).toEqual({ folder: root })
  expect(await findFolder(join(root, 'a.txt'))).toEqual({
    folder: root,
    file: join(root, 'a.txt')
  })
  expect(await findFolder(join(root, 'no', 'where', 'x'))).toEqual({ folder: root })
})

it('creates and renames without ever replacing a file', async () => {
  expect(await createEntry(root, 'new.md', false)).toBe(join(root, 'new.md'))
  await expect(createEntry(root, 'a.txt', false)).rejects.toThrow('already exists')
  await expect(createEntry(root, '../out', true)).rejects.toThrow('cannot be used')
  await expect(renameEntry(join(root, 'new.md'), 'a.txt')).rejects.toThrow('already exists')
  expect(await renameEntry(join(root, 'a.txt'), 'A.txt')).toBe(join(root, 'A.txt'))
  expect(await readFile(join(root, 'A.txt'), 'utf8')).toBe('one')
})

it('copies beside the original and moves only into free places', async () => {
  const file = join(root, 'a.txt')
  expect(await transferEntries([file], root, false)).toEqual([join(root, 'a copy.txt')])
  expect(await transferEntries([file], root, false)).toEqual([join(root, 'a copy 2.txt')])
  const sub = join(root, 'sub')
  expect(await transferEntries([sub], root, false)).toEqual([join(root, 'sub copy')])
  expect(await readFile(join(root, 'sub copy', 'inner.txt'), 'utf8')).toBe('inner')
  expect(await transferEntries([file], sub, true)).toEqual([join(sub, 'a.txt')])
  await writeFile(file, 'two')
  await expect(transferEntries([file], sub, true)).rejects.toThrow('already exists in "sub"')
  expect(await readFile(join(sub, 'a.txt'), 'utf8')).toBe('one')
  await expect(transferEntries([sub], sub, true)).rejects.toThrow('into itself')
  await expect(transferEntries([sub], sub, false)).rejects.toThrow('into itself')
  expect(await transferEntries([file], root, true)).toEqual([])
})
