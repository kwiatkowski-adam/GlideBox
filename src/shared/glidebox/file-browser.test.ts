import { expect, it } from 'vitest'
import {
  arrangeEntries,
  changedLabel,
  fileBrowserShell,
  fileBrowserStartPath,
  fileSize,
  gridStep,
  isFileBrowserShell,
  nameFilter,
  nameProblem,
  nameRank,
  parentFolder,
  pathsBetween,
  pathsForPrompt,
  pathSteps,
  readPins,
  writePins,
  type FileEntry
} from './file-browser'

const entry = (name: string, more: Partial<FileEntry> = {}): FileEntry => ({
  name,
  path: `/f/${name}`,
  directory: false,
  link: false,
  size: 1,
  changed: 0,
  ...more
})
const ORDER = {
  sort: 'name',
  reverse: false,
  foldersFirst: true,
  hidden: false,
  query: ''
} as const
const names = (entries: FileEntry[]): string[] => entries.map(({ name }) => name)

it('keeps the start path in the shell name', () => {
  const shell = fileBrowserShell('/a b/Zażółć:1')
  expect(isFileBrowserShell(shell)).toBe(true)
  expect(fileBrowserStartPath(shell)).toBe('/a b/Zażółć:1')
  expect(fileBrowserStartPath(fileBrowserShell())).toBeNull()
  expect(['/bin/zsh', 'glidebox-filesystem', undefined].some(isFileBrowserShell)).toBe(false)
})

it('arranges a folder', () => {
  const all = [
    entry('b10.ts', { size: 5, changed: 3 }),
    entry('b2.ts', { size: 9, changed: 1 }),
    entry('.env'),
    entry('A.md', { changed: 2 }),
    entry('zed', { directory: true })
  ]
  expect(names(arrangeEntries(all, ORDER))).toEqual(['zed', 'A.md', 'b2.ts', 'b10.ts'])
  expect(names(arrangeEntries(all, { ...ORDER, hidden: true }))).toContain('.env')
  expect(names(arrangeEntries(all, { ...ORDER, query: 'B1' }))).toEqual(['b10.ts'])
  expect(names(arrangeEntries(all, { ...ORDER, sort: 'changed' }))).toEqual([
    'zed',
    'b10.ts',
    'A.md',
    'b2.ts'
  ])
  // Turning the order around never moves files above folders.
  expect(names(arrangeEntries(all, { ...ORDER, reverse: true }))).toEqual([
    'zed',
    'b10.ts',
    'b2.ts',
    'A.md'
  ])
  expect(names(arrangeEntries(all, { ...ORDER, foldersFirst: false })).at(-1)).toBe('zed')
})

it('moves through the gallery like it looks', () => {
  // Folders 0 1 2 | 3 _ _ then files 4 5 6 | 7 8
  const grid = { columns: 3, folders: 4, total: 9 }
  const step = (index: number, key: 'up' | 'down' | 'left' | 'right') => gridStep(index, key, grid)
  expect([step(0, 'down'), step(2, 'down'), step(3, 'down')]).toEqual([3, 3, 4])
  expect([step(5, 'up'), step(8, 'up'), step(1, 'up')]).toEqual([3, 5, 1])
  expect([step(6, 'down'), step(7, 'down')]).toEqual([8, 7])
  expect([step(3, 'right'), step(4, 'left'), step(8, 'right'), step(0, 'left')]).toEqual([
    4, 3, 8, 0
  ])
  expect(gridStep(0, 'down', { columns: 2, folders: 0, total: 3 })).toBe(2)
})

it('selects a range either way round', () => {
  const all = ['a', 'b', 'c', 'd'].map((name) => entry(name))
  expect(pathsBetween(all, '/f/c', '/f/a')).toEqual(['/f/a', '/f/b', '/f/c'])
  expect(pathsBetween(all, '/f/gone', '/f/b')).toEqual(['/f/b'])
})

it('writes sizes and dates the way people read them', () => {
  expect([0, 999, 9_400, 24_600_000, 412_000].map(fileSize)).toEqual([
    '0 B',
    '999 B',
    '9 KB',
    '24.6 MB',
    '412 KB'
  ])
  const now = new Date(2026, 11, 16, 17)
  const label = (...at: [number, number, number, number, number]) =>
    changedLabel(new Date(...at).getTime(), now)
  expect(label(2026, 11, 16, 16, 4)).toBe('Today, 16:04')
  expect(label(2026, 11, 15, 9, 30)).toBe('Yesterday, 09:30')
  expect(label(2026, 11, 1, 9, 30)).toBe('1 Dec')
  expect(label(2024, 11, 1, 9, 30)).toBe('1 Dec 2024')
})

it('handles paths and names', () => {
  expect(pathSteps('/usr/lib').map(({ path }) => path)).toEqual(['/', '/usr', '/usr/lib'])
  expect(pathSteps('/Users/me/a/b', '/Users/me')).toEqual([
    { name: 'Home', path: '/Users/me' },
    { name: 'a', path: '/Users/me/a' },
    { name: 'b', path: '/Users/me/a/b' }
  ])
  expect(pathSteps('/Users/meg', '/Users/me')[0].path).toBe('/')
  expect([parentFolder('/a/b'), parentFolder('/a'), parentFolder('/')]).toEqual(['/a', '/', '/'])
  expect(['', ' ', '..', 'a/b'].every((name) => nameProblem(name) !== null)).toBe(true)
  expect(nameProblem('.env')).toBeNull()
  expect(pathsForPrompt(['/a/b.md', '/a b.md'])).toBe('/a/b.md "/a b.md"')
  expect(readPins(writePins(['/a', '/b c']) ?? '')).toEqual(['/a', '/b c'])
  expect(writePins([])).toBeNull()
})

it('searches by words, without case or accents', () => {
  const finds = (query: string, name: string): boolean => nameFilter(query)(name)
  expect(finds('split TEST', 'test-of-Splits.ts')).toBe(true)
  expect(finds('split foo', 'split.ts')).toBe(false)
  // One spelled as the disk may do it, with the accent as a letter of its own.
  expect(finds('żółw', 'Żółw.md'.normalize('NFD'))).toBe(true)
  expect(finds('zo', 'Żółw.md')).toBe(true)
  expect(
    ['notes.md', 'notes-old.md', 'my notes.md', 'footnotes.md'].map((name) =>
      nameRank(name, ['notes'])
    )
  ).toEqual([0, 1, 2, 3])
})
