import { useCallback, useEffect, useState } from 'react'
import { Archive, FileText, History, Loader2, Sparkles, StickyNote } from 'lucide-react'
import { getIntlLocale } from '@/i18n/i18n'
import { formatUiRelativeTime } from '@/i18n/relative-time-format'
import { useNow } from '@/lib/window-activity/use-now'
import type {
  BrainItem,
  BrainItemKind,
  BrainNoteKind,
  BrainUse
} from '../../../../shared/glidebox/brain/brain-types'
import { BarButton } from '../files/FileToolbar'
import { useItems, useOverview } from './brain-actions'
import type { Asked } from './brain-state'

export const KIND_ICONS: Record<BrainItemKind, typeof FileText> = {
  note: StickyNote,
  skill: Sparkles,
  memory: History,
  doc: FileText,
  record: Archive
}
export const KIND_NAMES: Record<BrainItemKind, string> = {
  note: 'Notes',
  skill: 'Skills',
  memory: 'Memories',
  doc: 'Docs',
  record: 'Earlier work'
}
export const KINDS: readonly BrainItemKind[] = ['note', 'skill', 'memory', 'doc', 'record']
/** Earlier work has no links, so the graph does without. */
export const GRAPH_KINDS: readonly BrainItemKind[] = KINDS.filter((kind) => kind !== 'record')
/** Earlier work is only there for people who keep it. */
export const kindsIn = (items: Record<BrainItemKind, number> | undefined) =>
  items?.record ? KINDS : GRAPH_KINDS
export const NOTE_KINDS: Record<BrainNoteKind, string> = {
  fact: 'Fact',
  'how-to': 'How-to',
  decision: 'Decision',
  pitfall: 'Pitfall'
}

export const kindOf = (ref: string): BrainItemKind => {
  const kind = ref.slice(0, ref.indexOf(':'))
  return KINDS.find((known) => known === kind) ?? 'doc'
}

export function KindIcon({ kind }: { kind: BrainItemKind }): React.JSX.Element {
  const Icon = KIND_ICONS[kind]
  return <Icon className="gbf-icon gbb-kind" data-kind={kind} aria-label={KIND_NAMES[kind]} />
}

const DAY = 86_400_000
const WEEK = 7 * DAY

export const fullDate = (at: string | number): string =>
  new Date(at).toLocaleString(getIntlLocale(), { dateStyle: 'full', timeStyle: 'short' })

function whenText(at: string, now: number): string {
  // The shared clock ticks once a minute, so it can be behind what was just saved.
  const ago = Math.max(0, now - Date.parse(at))
  if (Number.isNaN(ago)) {
    return ''
  }
  return ago < WEEK
    ? formatUiRelativeTime(-ago)
    : new Date(at).toLocaleDateString(getIntlLocale(), { dateStyle: 'medium' })
}

export function When({ at }: { at: string }): React.JSX.Element {
  const now = useNow(60_000)
  return (
    <time dateTime={at} title={fullDate(at)}>
      {whenText(at, now)}
    </time>
  )
}

export const count = (n: number): string => n.toLocaleString(getIntlLocale())
export const compact = (n: number): string =>
  n.toLocaleString(getIntlLocale(), { notation: 'compact', maximumFractionDigits: 1 })
export const plural = (n: number, one: string, many = `${one}s`): string =>
  `${count(n)} ${n === 1 ? one : many}`

const AGENTS: Record<string, string> = { claude: 'Claude', codex: 'Codex', you: 'You' }
export const agentName = (agent: string): string =>
  AGENTS[agent] ?? (agent ? agent[0].toUpperCase() + agent.slice(1) : 'An agent')

export const VERBS: Record<BrainUse['action'], string> = {
  search: 'Searched for',
  read: 'Opened',
  save: 'Saved',
  hint: 'Was pointed to',
  stuck: 'Failed twice and was pointed to'
}

/** The name of a project's id; the hash at its end is for the disk. */
export function useProjectName(): (id: string | null) => string {
  const projects = useOverview().value?.projects
  return useCallback(
    (id) =>
      id === null || id === 'global'
        ? 'Every project'
        : (projects?.find((project) => project.id === id)?.name ??
          id.replace(/-[0-9a-f]{10}$/, '')),
    [projects]
  )
}

/** The title of any ref, also of one that is gone or belongs to another project. */
export function useTitles(): (ref: string) => string {
  const items = useItems().value
  return (ref) => titlesOf(items).get(ref) ?? bareName(ref)
}

const titles = new WeakMap<readonly BrainItem[], Map<string, string>>()
const NONE = new Map<string, string>()

function titlesOf(items: readonly BrainItem[] | undefined): Map<string, string> {
  if (!items) {
    return NONE
  }
  let known = titles.get(items)
  if (!known) {
    known = new Map()
    for (const { ref, title } of items) {
      known.set(ref, title)
      const [file] = ref.split('#')
      if (!known.has(file)) {
        known.set(file, title.split(' › ')[0])
      }
    }
    titles.set(items, known)
  }
  return known
}

function bareName(ref: string): string {
  const name = ref.slice(ref.indexOf(':') + 1)
  return kindOf(ref) === 'note' ? (name.split('/').at(-1) ?? name).replaceAll('-', ' ') : name
}

// ---- States

/** Nothing for a moment, so a quick answer never flashes. */
export function Waiting(): React.JSX.Element {
  const [late, setLate] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => setLate(true), 200)
    return () => clearTimeout(timer)
  }, [])
  return (
    <div className="gbb-empty" role="status" aria-label="Loading">
      {late ? <Loader2 className="size-4 animate-spin motion-reduce:animate-none" /> : null}
    </div>
  )
}

export function Empty({
  title,
  children
}: {
  title: string
  children?: React.ReactNode
}): React.JSX.Element {
  return (
    <div className="gbb-empty">
      <p>{title}</p>
      {children}
    </div>
  )
}

export function Failed({ error, again }: { error: string; again: () => void }): React.JSX.Element {
  return (
    <div className="gbb-empty" role="alert">
      <p>{error}</p>
      <button type="button" className="gbb-do" onClick={again}>
        Try again
      </button>
    </div>
  )
}

/** Loading, failed, or the answer. A failed second try keeps the first answer on screen. */
export function Answer<T>({
  asked,
  children
}: {
  asked: Asked<T>
  children: (value: T) => React.ReactNode
}): React.JSX.Element {
  if (asked.value !== undefined) {
    return <>{children(asked.value)}</>
  }
  return asked.error ? <Failed error={asked.error} again={asked.again} /> : <Waiting />
}

/** A button of the bar that the Tab key reaches too. */
export const Tool = (props: React.ComponentProps<typeof BarButton>): React.JSX.Element => (
  <BarButton tabIndex={0} {...props} />
)

/** One Tab stop for a group of buttons: the arrows go through them, and pick where picking is harmless.
 *  Up and down stay free for the list below, unless the group has rows itself. */
export function rove(event: React.KeyboardEvent<HTMLElement>, picks = true, perColumn = 1): void {
  const steps = new Map([
    ['ArrowRight', perColumn],
    ['ArrowLeft', -perColumn]
  ])
  if (perColumn > 1) {
    steps.set('ArrowDown', 1).set('ArrowUp', -1)
  }
  const by = steps.get(event.key)
  const buttons = [...event.currentTarget.querySelectorAll('button')]
  const { activeElement } = document
  const now = activeElement instanceof HTMLButtonElement ? buttons.indexOf(activeElement) : -1
  if (by === undefined || now === -1 || event.metaKey || event.ctrlKey || event.altKey) {
    return
  }
  event.preventDefault()
  event.stopPropagation()
  const next = buttons[now + by]
  next?.focus()
  if (picks) {
    next?.click()
  }
}

/** A choice of a few, side by side. */
export function Choices<T extends string>({
  label,
  options,
  value,
  onChange
}: {
  label: string
  options: readonly (readonly [T, string])[]
  value: T
  onChange: (value: T) => void
}): React.JSX.Element {
  return (
    <div className="gbb-choices" role="radiogroup" aria-label={label} onKeyDown={rove}>
      {options.map(([option, name]) => (
        <button
          key={option}
          type="button"
          role="radio"
          aria-checked={value === option}
          tabIndex={value === option ? 0 : -1}
          onClick={() => onChange(option)}
        >
          {name}
        </button>
      ))}
    </div>
  )
}
