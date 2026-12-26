// Everything an agent in a place can know, read where it is: never copied, moved or edited.
import { lstat, readdir, realpath, stat } from 'node:fs/promises'
import { homedir } from 'node:os'
import { basename, join, parse, relative, sep } from 'node:path'
import { runProcess } from '@orca/process-host'
import type { DiscoveredSkill } from '../../../shared/skills/discovery/skills'
import type { BrainItemKind } from '../../../shared/glidebox/brain/brain-types'
import { discoverSkills } from '../../skills/discovery/skill-native-discovery'
import type { BrainNotes } from './brain-notes'
import type { BrainPlace } from './brain-place'
import { claudeProjectFolder } from './brain-transcripts'

export type BrainScope = 'global' | `p:${string}` | `d:${string}`

export type BrainSource = {
  path: string
  scope: BrainScope
  kind: BrainItemKind
  ref: string
  /** Given by whoever found it; read from the file otherwise. */
  title?: string
  line?: string
  /** Changes when the file does. */
  stamp: string
}

const MAX_DOCS = 5_000
const MAX_DOC_BYTES = 512 * 1024
const MAX_FOLDERS = 2_000
const DOC = /\.(?:md|mdx|markdown)$/i
/** Agents get these on their own, or they are skills. */
const NOT_A_DOC = /^(?:claude|claude\.local|agents|gemini|skill|memory)\.md$/i
const SKIPPED = new Set(['node_modules', 'vendor', 'dist', 'build', 'out', 'target', 'venv'])

type Found = Omit<BrainSource, 'stamp'>

async function stamped(found: Found, maxBytes = Infinity): Promise<BrainSource[]> {
  try {
    // A repo can hold a link that is named like a doc or skill and leads to a private file. Agents open
    // entries without asking, so a doc is never a link, and whatever a link leads to is markdown too.
    if (
      (found.kind === 'doc' && (await lstat(found.path)).isSymbolicLink()) ||
      !DOC.test(await realpath(found.path))
    ) {
      return []
    }
    const { mtimeMs, size } = await stat(found.path)
    return size > maxBytes
      ? []
      : [{ ...found, stamp: `${mtimeMs}:${size}:${found.ref}:${found.line ?? ''}` }]
  } catch {
    return []
  }
}

const skillName = (skill: DiscoveredSkill): string =>
  skill.pluginName ? `${skill.pluginName}:${skill.name}` : skill.name

function skillSources(skills: readonly DiscoveredSkill[], scope: BrainScope): Found[] {
  const byRef = new Map<string, Found>()
  // Sorted, so the same copy of a skill keeps the plain name every time.
  for (const skill of [...skills].sort((a, b) => (a.skillFilePath < b.skillFilePath ? -1 : 1))) {
    const title = skillName(skill)
    const found: Found = {
      path: skill.skillFilePath,
      scope,
      kind: 'skill',
      ref: `skill:${title}`,
      title,
      line: skill.description ?? ''
    }
    const twin = byRef.get(found.ref)
    if (!twin) {
      byRef.set(found.ref, found)
    } else if (twin.line !== found.line) {
      // The same name with other content, in another agent's folder.
      found.ref += `@${basename(parse(skill.rootPath).dir).replace(/^\./, '')}`
      byRef.set(found.ref, found)
    }
  }
  return [...byRef.values()]
}

async function allSkills(place: BrainPlace): Promise<Found[]> {
  const everywhere = (await discoverSkills({ includeCwd: false })).skills
  const here = isHomeOrTop(place.root) ? [] : (await discoverSkills({ cwd: place.root })).skills
  const known = new Set(everywhere.map((skill) => skill.skillFilePath))
  return [
    ...skillSources(everywhere, 'global'),
    ...skillSources(
      here.filter((skill) => !known.has(skill.skillFilePath)),
      `d:${place.root}`
    )
  ]
}

const isHomeOrTop = (folder: string): boolean =>
  folder === homedir() || parse(folder).root === folder

/** The markdown in a folder that git doesn't manage, without going through a whole disk. */
async function walkDocs(root: string): Promise<string[]> {
  const docs: string[] = []
  const queue = [root]
  for (let i = 0; i < queue.length && i < MAX_FOLDERS && docs.length < MAX_DOCS; i++) {
    const entries = await readdir(queue[i], { withFileTypes: true }).catch(() => [])
    for (const entry of entries) {
      if (entry.name.startsWith('.')) {
        continue
      }
      const path = join(queue[i], entry.name)
      if (entry.isDirectory() && !SKIPPED.has(entry.name)) {
        queue.push(path)
      } else if (entry.isFile() && DOC.test(entry.name)) {
        docs.push(path)
      }
    }
  }
  return docs
}

async function docPaths(place: BrainPlace): Promise<string[]> {
  if (isHomeOrTop(place.root)) {
    return []
  }
  if (!place.isRepo) {
    return walkDocs(place.root)
  }
  try {
    const args = ['-c', 'core.quotePath=false', 'ls-files', '-z', '--cached', '--others']
    const { code, stdout } = await runProcess({
      program: 'git',
      args: [...args, '--exclude-standard', '--', '*.md', '*.mdx', '*.markdown'],
      cwd: place.root,
      timeoutMs: 10_000,
      maxOutputBytes: 16 * 1024 * 1024
    })
    if (code !== 0) {
      return await walkDocs(place.root)
    }
    return stdout
      .split('\0')
      .filter(Boolean)
      .map((path) => join(place.root, path))
  } catch {
    return walkDocs(place.root)
  }
}

async function memories(place: BrainPlace, project: string): Promise<Found[]> {
  const folders = [...new Set([place.root, place.repo])].map((path) =>
    join(claudeProjectFolder(path), 'memory')
  )
  const found = await Promise.all(
    folders.map(async (folder) =>
      (await readdir(folder).catch(() => []))
        .filter((name) => DOC.test(name) && !NOT_A_DOC.test(name))
        .map((name): Found => ({
          path: join(folder, name),
          scope: `p:${project}`,
          kind: 'memory',
          ref: `memory:${name.replace(DOC, '')}`
        }))
    )
  )
  return found.flat()
}

export type BrainFindings = {
  scopes: BrainScope[]
  sources: BrainSource[]
  /** Kinds that could not be listed now: what is known of them stays. */
  unknown: BrainItemKind[]
}

/** A source that can't be read is left out, never the rest. */
export async function findBrainSources(
  place: BrainPlace,
  notes: BrainNotes
): Promise<BrainFindings> {
  const project = notes.projectOf(place)
  const noteSources = ['global', project].flatMap((owner) =>
    notes.ids(owner).map((id): Found => ({
      path: notes.path(id),
      scope: owner === 'global' ? 'global' : `p:${owner}`,
      kind: 'note',
      ref: `note:${id}`
    }))
  )
  const recordSources = notes.records.names(project).map((name): Found => ({
    path: notes.records.path(`${project}/${name}`),
    scope: `p:${project}`,
    kind: 'record',
    ref: `record:${project}/${name}`
  }))
  const [skills, docs, memory] = await Promise.all([
    allSkills(place).catch((): null => null),
    docPaths(place).catch((): null => null),
    memories(place, project).catch((): Found[] => [])
  ])
  const docSources = (docs ?? [])
    .filter((path) => !NOT_A_DOC.test(basename(path)))
    .slice(0, MAX_DOCS)
    .map((path): Found => ({
      path,
      scope: `d:${place.root}`,
      kind: 'doc',
      ref: `doc:${relative(place.root, path).split(sep).join('/')}`
    }))
  const stampedAll = await Promise.all([
    ...[...(skills ?? []), ...noteSources, ...recordSources, ...memory].map((found) =>
      stamped(found)
    ),
    ...docSources.map((found) => stamped(found, MAX_DOC_BYTES))
  ])
  return {
    scopes: ['global', `p:${project}`, `d:${place.root}`],
    sources: stampedAll.flat(),
    unknown: [...(skills ? [] : ['skill' as const]), ...(docs ? [] : ['doc' as const])]
  }
}
