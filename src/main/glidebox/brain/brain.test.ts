import { execFileSync } from 'node:child_process'
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { formatBrainNote, parseBrainNote } from '../../../shared/glidebox/brain/brain-note'
import type { BrainNoteDraft } from '../../../shared/glidebox/brain/brain-types'
import { Brain } from './brain'
import { brainChanges } from './brain-history'
import { brainPlace } from './brain-place'

let folder: string
let repo: string
let brain: Brain

const git = (cwd: string, ...args: string[]): void => {
  execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], {
    cwd,
    stdio: 'ignore'
  })
}
const draft = (over: Partial<BrainNoteDraft> = {}): BrainNoteDraft => ({
  title: 'Release needs the signing key',
  description: 'Before a release, unlock the signing key or the upload fails',
  kind: 'pitfall',
  body: 'Run the unlock step first.',
  by: 'claude',
  ...over
})
async function saved(over: Partial<BrainNoteDraft> = {}, update?: string): Promise<string> {
  const result = await brain.save(repo, draft(over), { update, anyway: true })
  return 'note' in result ? result.note.id : ''
}

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'brain-'))
  vi.stubEnv('HOME', folder)
  vi.stubEnv('USERPROFILE', folder)
  vi.stubEnv('CLAUDE_CONFIG_DIR', '')
  repo = join(folder, 'shop')
  mkdirSync(repo)
  git(repo, 'init')
  git(repo, 'remote', 'add', 'origin', 'https://user:hunter2@example.com/shop.git')
  git(repo, 'commit', '--allow-empty', '-m', 'one')
  brain = new Brain(join(folder, 'brain'))
})
afterEach(() => {
  brain.close()
  vi.unstubAllEnvs()
  rmSync(folder, { recursive: true, force: true })
})

it('reads back every note it writes, and keeps header lines it does not know', () => {
  const text = `---\ntitle: "a: b # c"\ndescription: 'it''s "quoted"'\nkind: decision\ntags:\n  - one\n---\n\n---\nnot a header\n[[x|y]]\n`
  const note = parseBrainNote('global/a', text, '2026-01-01T00:00:00.000Z')
  expect(note).toMatchObject({
    title: 'a: b # c',
    description: `it's "quoted"`,
    kind: 'decision',
    extra: { tags: ['one'] },
    body: '---\nnot a header\n[[x|y]]'
  })
  expect(note && parseBrainNote('global/a', formatBrainNote(note), '')).toEqual(note)
  expect(parseBrainNote('global/a', '---\nkind: [\n---\nx', '')).toBeNull()
  expect(parseBrainNote('global/a', '---\nstatus: blocked\n---\nx', '')?.status).toBe('review')
})

it('never leaves its folder and never stores a secret', async () => {
  for (const id of ['../../x', 'global/../x', 'global/..', '/etc/passwd', 'global/a/b', 'a\\b/c']) {
    expect(() => brain.notes.path(id)).toThrow()
  }
  await expect(brain.read(repo, 'doc:../../../etc/passwd')).rejects.toThrow()
  const secret = `ghp_${'a1B2'.repeat(9)}`
  const id = await saved({
    title: '../../evil',
    body: `token ${secret}`,
    evidence: `see ${secret}`
  })
  expect(brain.notes.path(id).startsWith(join(folder, 'brain', 'projects'))).toBe(true)
  const files = readdirSync(join(folder, 'brain'), { recursive: true, withFileTypes: true })
  const texts = files
    .filter((file) => file.isFile())
    .map((file) => readFileSync(join(file.parentPath, file.name), 'latin1'))
  expect(texts.length).toBeGreaterThan(3)
  expect(texts.filter((text) => text.includes('hunter2') || text.includes(secret))).toEqual([])
})

it('undoes a change, and refuses when something newer would be lost', async () => {
  const id = await saved()
  await saved({ body: 'Second text.' }, id)
  const [edit] = brainChanges(brain.home)
  writeFileSync(brain.notes.path(id), 'my own words')
  expect(() => brain.notes.undo(edit.id)).toThrow(/changed since/)
  expect(readFileSync(brain.notes.path(id), 'utf8')).toBe('my own words')
  writeFileSync(brain.notes.path(id), edit.files[0].after ?? '')
  brain.notes.undo(edit.id)
  expect(brain.notes.get(id)?.body).toBe('Run the unlock step first.')
  brain.notes.remove(id)
  expect(existsSync(brain.notes.path(id))).toBe(false)
  brain.notes.undo(brainChanges(brain.home)[0].id)
  expect(brain.notes.get(id)?.body).toBe('Run the unlock step first.')
})

it('keeps a note from outside away from agents until a person accepts it', async () => {
  const find = async () => (await brain.search(repo, 'release signing key')).map((hit) => hit.ref)
  const id = await saved({ outside: true })
  expect(await find()).not.toContain(`note:${id}`)
  brain.notes.decide(id, 'accept')
  await brain.refresh(repo, true)
  expect(await find()).toContain(`note:${id}`)
  // An outside version of an accepted note waits beside it, then takes its place.
  const next = await saved({ outside: true, body: 'From the web.' }, id)
  expect(next).not.toBe(id)
  expect(brain.notes.get(id)?.body).toBe('Run the unlock step first.')
  brain.notes.decide(next, 'accept')
  expect(brain.notes.get(id)?.body).toBe('From the web.')
  expect(brain.notes.get(next)).toBeNull()
})

it('keeps projects apart, joins worktrees, and shares only what a person shared', async () => {
  const other = join(folder, 'other')
  const tree = join(folder, 'tree')
  mkdirSync(other)
  git(repo, 'worktree', 'add', tree)
  const id = await saved({ forEveryone: true })
  const finds = async (cwd: string) =>
    (await brain.search(cwd, 'release signing key')).some((hit) => hit.kind === 'note')
  expect(await finds(tree)).toBe(true)
  expect(await finds(other)).toBe(false)
  await expect(brain.read(other, `note:${id}`)).rejects.toThrow()
  const shared = brain.notes.decide(id, 'share')
  await brain.refresh(other, true)
  expect(await finds(other)).toBe(true)
  // An agent's new version of a shared note stays in its project until it is shared too.
  const proposal = await saved({ body: 'Changed.' }, shared?.id)
  expect(proposal.startsWith('global/')).toBe(false)
  expect(brain.notes.get(shared?.id ?? '')?.body).toBe('Run the unlock step first.')
})

it('finds the notes of a repo that moved', async () => {
  const id = await saved()
  renameSync(repo, join(folder, 'moved'))
  const place = brain.place(join(folder, 'moved'))
  expect(id.startsWith(`${place.project}/`)).toBe(true)
  expect(brainPlace(join(folder, 'moved')).project).not.toBe(place.project)
})

it('loses no note when several processes save at once', async () => {
  const brains = [1, 2, 3, 4].map(() => new Brain(join(folder, 'brain')))
  await Promise.all(
    brains.flatMap((one) =>
      Array.from({ length: 5 }, () => one.save(repo, draft(), { anyway: true }))
    )
  )
  brains.forEach((one) => one.close())
  expect(brain.notes.ids(brain.place(repo).project)).toHaveLength(20)
})

it('rebuilds an index that is broken', async () => {
  const id = await saved()
  brain.close()
  writeFileSync(
    join(folder, 'brain', '.cache', 'index-v1.sqlite'),
    'not a database at all, just text'
  )
  brain = new Brain(join(folder, 'brain'))
  expect((await brain.search(repo, 'release signing key')).map((hit) => hit.ref)).toContain(
    `note:${id}`
  )
})
