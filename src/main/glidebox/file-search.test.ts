import { mkdir, mkdtemp, realpath, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { bestPaths, indexQuery, searchFiles } from './file-search'

let root: string
beforeEach(async () => {
  root = await realpath(await mkdtemp(join(tmpdir(), 'glidebox search ')))
  await mkdir(join(root, 'one', 'two'), { recursive: true })
  await mkdir(join(root, 'one', '.secret'))
  await writeFile(join(root, 'plan.md'), '')
  await writeFile(join(root, 'one', 'my plan [1].md'), 'found')
  await writeFile(join(root, 'one', 'two', 'plan.txt'), '')
  await writeFile(join(root, 'one', '.secret', 'plan.md'), '')
})
afterEach(() => rm(root, { recursive: true, force: true }))

it('asks Spotlight for names that hold every word', () => {
  expect(indexQuery(['a"b*', 'c'], 'full')).toBe(
    'kMDItemFSName == "*a\\"b\\**"cd && kMDItemFSName == "*c*"cd'
  )
  expect(indexQuery(['plan'], 'quick')).toBe('kMDItemFSName == "plan*"cdw')
})

it('puts the closest match first and leaves out what is not asked for', () => {
  const found = [
    '/Users/me/Library/plan',
    '/Users/me/plan.md',
    '/Users/me/a/explanation.md',
    '/Users/me/a/b/plan.md',
    '/Users/me/a/plan.md',
    '/Users/me/a/.git/plan.md',
    '/Users/me/a/planning.md',
    '/Users/me/node_modules/plan',
    '/Users/other/a/plan.md'
  ]
  const best = (folder: string, hidden = false): string[] =>
    bestPaths(found, folder, ['plan'], { hidden, home: '/Users/me' })
  expect(best('/Users/me')).toEqual([
    '/Users/me/a/plan.md',
    '/Users/me/a/b/plan.md',
    '/Users/me/a/planning.md',
    '/Users/me/a/explanation.md',
    '/Users/me/node_modules/plan'
  ])
  expect(best('/Users/me', true)).toContain('/Users/me/a/.git/plan.md')
  expect(best('/')).toContain('/Users/other/a/plan.md')
})

// The temporary folder is not in Spotlight's index, as node_modules and many disks are not.
it('looks through a folder the index leaves out', async () => {
  const search = (query: string, more: object = {}) =>
    searchFiles(root, query, {
      pass: 'full',
      hidden: false,
      signal: new AbortController().signal,
      ...more
    })
  const found = await search('plan')
  expect(found.map(({ name, below }) => [name, below])).toEqual([
    ['plan.txt', 'one/two'],
    ['my plan [1].md', 'one']
  ])
  expect(found[1]).toMatchObject({ directory: false, link: false, size: 5 })
  expect((await search('PLAN [1]')).map(({ name }) => name)).toEqual(['my plan [1].md'])
  expect((await search('two'))[0]).toMatchObject({ directory: true, below: 'one' })
  expect(await search('plan', { hidden: true })).toHaveLength(3)
  expect(await search('  ')).toEqual([])
  // Never below the home folder itself, which would make macOS ask for permission.
  expect(await search('plan', { home: root })).toEqual([])
  // Paths keep the name the folder was opened under.
  const link = `${root}-link`
  await symlink(root, link)
  const [first] = await searchFiles(link, 'plan', {
    pass: 'full',
    hidden: false,
    signal: new AbortController().signal
  })
  await rm(link)
  expect(first.path).toBe(join(link, 'one', 'two', 'plan.txt'))
})
