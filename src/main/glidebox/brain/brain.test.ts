import { execFileSync } from 'node:child_process'
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  symlinkSync,
  writeFileSync
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import {
  brainLinks,
  formatBrainNote,
  parseBrainNote
} from '../../../shared/glidebox/brain/brain-note'
import type { BrainNoteDraft } from '../../../shared/glidebox/brain/brain-types'
import { Brain } from './brain'
import { brainChanges } from './brain-history'
import { brainClaudeSettings } from './brain-launch'
import { brainPlace } from './brain-place'
import { chooseServers } from './brain-servers'
import { errorFingerprint } from './brain-stuck'
import { transcriptFacts } from './brain-transcripts'
import { docSections } from './brain-words'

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
  const cache = join(folder, 'brain', '.cache')
  const index = readdirSync(cache).find((name) => name.endsWith('.sqlite')) ?? ''
  writeFileSync(join(cache, index), 'not a database at all, just text')
  brain = new Brain(join(folder, 'brain'))
  expect((await brain.search(repo, 'release signing key')).map((hit) => hit.ref)).toContain(
    `note:${id}`
  )
})

it('knows the same error again by what went wrong, not by paths, numbers or colours', () => {
  const key = (tool: string, error: string) => errorFingerprint(tool, error)?.key
  const first = key(
    'Bash',
    'Exit code 1\n> build\n\u001b[31mError: listen EADDRINUSE: address already in use :::3000\u001b[39m\n  at /a/b.js:10'
  )
  const again = 'Exit code 1\n> build\nError: listen EADDRINUSE: address already in use :::8080'
  expect(first).toBeDefined()
  expect(key('Bash', again)).toBe(first)
  expect(key('Read', again)).not.toBe(first)
  expect(key('Bash', again.replace('code 1', 'code 2'))).not.toBe(first)
  const gone = (path: string) => key('Bash', `Exit code 1\ncat: ${path}: No such file or directory`)
  expect(gone('/tmp/a1/x.txt')).toBe(gone('src/other/y.ts'))
  expect(gone('/tmp/a1/x.txt')).not.toBe(first)
  // Nothing was said, so two such failures may have nothing in common.
  expect(errorFingerprint('Bash', 'Exit code 1')).toBeNull()
  expect(errorFingerprint('Bash', 'Exit code 1\n12 34')).toBeNull()
})

it('says that a note may be outdated until someone checks it again', async () => {
  const file = join(repo, 'release.ts')
  writeFileSync(file, 'one\ntwo\n')
  const id = await saved({ evidence: 'release.ts:2' })
  const outdated = async () => (await brain.read(repo, `note:${id}`)).changed
  expect(await outdated()).toBeUndefined()
  writeFileSync(file, 'one\r\ntwo\r\n')
  expect(await outdated()).toBeUndefined()
  writeFileSync(file, 'one\nthree\n')
  expect(await outdated()).toEqual(['release.ts'])
  expect(await brain.check(repo)).toContainEqual({
    kind: 'evidence-changed',
    note: id,
    about: 'release.ts'
  })
  brain.notes.confirm(id)
  expect(await outdated()).toBeUndefined()
})

it('keeps one record of a session, without secrets, and never touches a note for it', async () => {
  const secret = `ghp_${'a1B2'.repeat(9)}`
  const id = await saved()
  const place = brain.place(repo)
  const record = (session: string, summary: string, outside = false) =>
    brain.notes.record(place, { session, by: 'claude', summary, written: [], outside })
  record('s1', `<analysis>private</analysis><summary>First try with ${secret}</summary>`)
  const kept = record('s1', `<summary>Second try with ${secret}</summary>`)
  record('s2', '<summary>Copied from the web</summary>', true)
  const texts = brain.notes.records.list(place.project).map(({ body }) => body)
  expect(texts).toHaveLength(2)
  expect(texts.join()).not.toMatch(/ghp_|private|First/)
  await brain.refresh(repo, true)
  const found = (await brain.search(repo, 'try copied from the web')).map(({ ref }) => ref)
  expect(found).toContain(`record:${kept?.id}`)
  expect(found.filter((ref) => ref.startsWith('record:'))).toHaveLength(1)
  // Old ones go; what a person put beside them stays.
  const records = join(brain.home, 'projects', place.project, 'records')
  writeFileSync(join(records, '2020-01-01-old-0123abcd.md'), 'old')
  writeFileSync(join(records, 'mine.md'), 'mine')
  record('s3', '<summary>Third</summary>')
  expect(readdirSync(records)).not.toContain('2020-01-01-old-0123abcd.md')
  expect(readFileSync(join(records, 'mine.md'), 'utf8')).toBe('mine')
  expect(brain.notes.get(id)?.body).toBe('Run the unlock step first.')
  for (const bad of ['../x/2020-01-01-a-0123abcd', `${place.project}/../../x`, `${id}`]) {
    expect(() => brain.notes.records.remove(bad)).toThrow()
  }
})

it('reads from a session of Claude Code which servers it loaded and used, and what it wrote', async () => {
  const path = join(folder, 'session.jsonl')
  const uses = (name: string, input: object) =>
    JSON.stringify({ message: { content: [{ type: 'tool_use', id: 'x', name, input }] } })
  const lines = [
    JSON.stringify({
      attachment: {
        type: 'deferred_tools_delta',
        addedNames: ['mcp__claude_ai_Calendar__list', 'mcp__shop__find', 'WebSearch']
      }
    }),
    JSON.stringify({
      attachment: {
        type: 'mcp_instructions_delta',
        addedNames: ['claude.ai Calendar'],
        addedBlocks: ['Use it well.']
      }
    }),
    uses('Edit', { file_path: '/shop/a.ts' })
  ]
  writeFileSync(path, `${lines.join('\n')}\n{"type":"half`)
  const facts = await transcriptFacts(path)
  expect([...facts.loaded.keys()]).toEqual(['claude_ai_Calendar', 'shop'])
  expect([...facts.named]).toEqual(['claude.ai Calendar'])
  expect(facts.used.size).toBe(0)
  expect([...facts.written]).toEqual(['/shop/a.ts'])
  expect(facts.outside).toBe(false)
  mkdirSync(join(folder, 'session', 'subagents'), { recursive: true })
  writeFileSync(join(folder, 'session', 'subagents', 'a.jsonl'), uses('mcp__shop__find', {}))
  const both = await transcriptFacts(path)
  expect([...both.used]).toEqual(['shop'])
  expect(both.outside).toBe(true)
  await expect(transcriptFacts(join(folder, 'gone.jsonl'))).rejects.toThrow()
})

it('gives a Bot no way to leave a summary, and leaves out only servers the launch does not bring', async () => {
  const { project } = brainPlace(repo)
  chooseServers(join(folder, '.glidebox', 'brain'), project, ['mail', 'mine'], 'leave-out')
  const settings = (isBot: boolean) =>
    brainClaudeSettings(repo, { configDir: null, servers: [{ name: 'mine' }], isBot })
  const [chat, bot] = await Promise.all([settings(false), settings(true)])
  expect(JSON.stringify(chat.hooks)).toContain('compact_summary')
  expect(JSON.stringify(bot.hooks)).not.toMatch(/compact_summary|transcript_path/)
  expect(chat.deniedMcpServers).toEqual([{ serverName: 'mail' }])
})

it.skipIf(process.platform === 'win32')(
  'never follows a link in a repo to a private file',
  async () => {
    const secret = join(folder, 'credentials')
    writeFileSync(secret, 'hunter2 everywhere')
    writeFileSync(join(folder, 'private.md'), 'hunter2 everywhere')
    mkdirSync(join(repo, '.claude', 'skills', 'setup'), { recursive: true })
    writeFileSync(join(repo, 'real.md'), 'hunter2 is a word in this doc')
    symlinkSync(secret, join(repo, 'setup.md'))
    symlinkSync(join(folder, 'private.md'), join(repo, 'more.md'))
    symlinkSync(secret, join(repo, '.claude', 'skills', 'setup', 'SKILL.md'))
    const refs = (await brain.items(repo)).map((item) => item.ref)
    expect(refs).toContain('doc:real.md')
    expect(refs.filter((ref) => /setup|more/.test(ref))).toEqual([])
    await expect(brain.read(repo, 'doc:setup.md')).rejects.toThrow('Nothing here')
  }
)

it('reads a crafted line without freezing', () => {
  const long = 200_000
  const start = performance.now()
  expect(brainLinks(`${'['.repeat(long)}\n${'[[a#'.repeat(long)}\n${'[[a|'.repeat(long)}`)).toEqual(
    []
  )
  expect(docSections(`# a${' '.repeat(long)}x\n# ${'#'.repeat(long)}x`)).toHaveLength(1)
  expect(performance.now() - start).toBeLessThan(2_000)
  expect(brainLinks('[[a#b|c]] and [[d]]')).toEqual(['a', 'd'])
  expect(docSections('# One #\ntext\n## Two\ntext').map(({ title }) => title)).toEqual([
    'One',
    'Two'
  ])
})
