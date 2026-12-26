// A note file: a YAML header Obsidian and other editors read too, then markdown.
import { parse, stringify } from 'yaml'
import { BRAIN_NOTE_KINDS, type BrainNote, type BrainNoteKind } from './brain-types'

const HEADER = /^﻿?---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/
const KNOWN = new Set(
  'title description kind status forEveryone outside by session evidence created checked'.split(' ')
)

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const oneLine = (value: unknown): string =>
  typeof value === 'string' || typeof value === 'number'
    ? String(value).replace(/\s+/g, ' ').trim()
    : ''

const isKind = (value: unknown): value is BrainNoteKind =>
  BRAIN_NOTE_KINDS.some((kind) => kind === value)

const day = (value: unknown, fallback: string): string => {
  const text = value instanceof Date ? value.toISOString() : oneLine(value)
  return Number.isNaN(Date.parse(text)) ? fallback : text
}

/** Reads any markdown file as a note, so one written by hand counts too. Null: its header is broken. */
export function parseBrainNote(id: string, text: string, changedAt: string): BrainNote | null {
  const header = HEADER.exec(text)
  let fields: Record<string, unknown> = {}
  if (header) {
    try {
      const read: unknown = parse(header[1], { schema: 'core' })
      fields = isRecord(read) ? read : {}
    } catch {
      return null
    }
  }
  const body = (header ? text.slice(header[0].length) : text.replace(/^﻿/, '')).trim()
  const heading = /^#\s+(.+)$/m.exec(body)?.[1]
  const firstLine = body.split('\n').find((line) => line.trim() && !line.startsWith('#')) ?? ''
  return {
    id,
    title: oneLine(fields.title) || oneLine(heading) || id.slice(id.indexOf('/') + 1),
    description: oneLine(fields.description) || oneLine(firstLine).slice(0, 200),
    kind: isKind(fields.kind) ? fields.kind : 'fact',
    // A status this version doesn't know must not reach agents.
    status: fields.status === undefined || fields.status === 'active' ? 'active' : 'review',
    forEveryone: fields.forEveryone === true,
    outside: fields.outside === true,
    by: oneLine(fields.by) || 'you',
    session: oneLine(fields.session) || null,
    evidence: oneLine(fields.evidence) || null,
    created: day(fields.created, changedAt),
    checked: day(fields.checked, changedAt),
    body,
    extra: Object.fromEntries(Object.entries(fields).filter(([key]) => !KNOWN.has(key)))
  }
}

export function formatBrainNote(note: BrainNote): string {
  const { title, description, kind, status, forEveryone, outside, by, session, evidence } = note
  const header = {
    title: oneLine(title),
    description: oneLine(description),
    kind,
    status,
    ...(forEveryone ? { forEveryone } : {}),
    ...(outside ? { outside } : {}),
    by: oneLine(by),
    ...(session ? { session } : {}),
    ...(evidence ? { evidence: oneLine(evidence) } : {}),
    created: note.created,
    checked: note.checked,
    ...note.extra
  }
  return `---\n${stringify(header, { lineWidth: 0 })}---\n\n${note.body.trim()}\n`
}

/** The targets of `[[links]]`, without aliases, headings, or anything inside code. */
export function brainLinks(body: string): string[] {
  const prose = body.replace(/```[\s\S]*?(?:```|$)|`[^`\n]*`/g, '')
  // No part takes a `[`: otherwise a line of many brackets takes minutes.
  const targets = [...prose.matchAll(/\[\[([^[\]|#\n]+)(?:#[^[\]|\n]*)?(?:\|[^[\]\n]*)?\]\]/g)]
  return [...new Set(targets.map((match) => match[1].trim()).filter(Boolean))]
}

const RESERVED = /^(?:con|prn|aux|nul|com\d|lpt\d|index|log)$/

/** A file name every system accepts; letters of every script stay. */
export function brainSlug(title: string): string {
  const slug = [
    ...title
      .normalize('NFKC')
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, '-')
  ]
    .slice(0, 60)
    .join('')
    .replace(/^-+|-+$/g, '')
  return slug === '' || RESERVED.test(slug) ? `note${slug && `-${slug}`}` : slug
}
