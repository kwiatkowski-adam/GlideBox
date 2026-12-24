import { useEffect, useEffectEvent, useSyncExternalStore } from 'react'
import { create } from 'zustand'
import { extractIpcErrorMessage } from '@/runtime/errors/ipc-error'
import type { BrainItemKind, BrainNoteKind } from '../../../../shared/glidebox/brain/brain-types'
import { brainTabSession } from '../../../../shared/glidebox/brain/brain-tab'

// ---- Each tab

export const BRAIN_VIEWS = [
  'overview',
  'library',
  'review',
  'graph',
  'timeline',
  'activity',
  'projects'
] as const
/** `check` opens from the menu and has no place in the bar. */
export type BrainView = (typeof BRAIN_VIEWS)[number] | 'check'

export type NoteDraft = {
  title: string
  description: string
  kind: BrainNoteKind
  body: string
  evidence: string | null
  /** The note being changed; none for a new one. */
  update?: string
  /** A new note for every project. */
  everywhere?: boolean
  /** The folder of the project it is for, when that is not the tab's own. */
  root?: string
  /** What the fields held at the start, to know whether something would be lost. */
  start: string
}

/** Kept for each tab, also after a restart. */
type Remembered = {
  view: BrainView
  kind: BrainItemKind | 'all'
  /** The ref of the entry on screen. */
  chosen: string | null
  activity: 'used' | 'changes'
  graph: {
    /** `mind`: the same dots, by what agents did with them. */
    mode: 'graph' | 'mind'
    flat: boolean
    every: boolean
    list: boolean
    panel: boolean
    unlinked: boolean
    hidden: readonly BrainItemKind[]
    color: 'kind' | 'topic' | 'project'
    /** Sliders, from 0 to 1. */
    names: number
    dots: number
    center: number
    repel: number
    distance: number
  }
  draft: NoteDraft | null
}

export type BrainTabState = Remembered & {
  query: string
  /** Which of the matches Enter went to in the graph; -1 for none. */
  match: number
  /** The agent session on screen in Activity. */
  session: string | null
  change: string | null
  project: string | null
}

export const GRAPH_START: BrainTabState['graph'] = {
  mode: 'graph',
  flat: true,
  every: false,
  list: false,
  panel: false,
  unlinked: true,
  hidden: [],
  color: 'kind',
  names: 0.5,
  dots: 0.5,
  center: 0.5,
  repel: 0.5,
  distance: 0.5
}

const FRESH: BrainTabState = {
  view: 'overview',
  kind: 'all',
  chosen: null,
  activity: 'used',
  graph: GRAPH_START,
  query: '',
  match: -1,
  draft: null,
  session: null,
  change: null,
  project: null
}
const STORAGE_KEY = 'glidebox.brainTabs'
const MAX_REMEMBERED = 100

export const useBrainTabs = create<Record<string, BrainTabState>>(() => ({}))
export const brainTab = (tabId: string): BrainTabState | undefined => useBrainTabs.getState()[tabId]

function rememberedTabs(): Record<string, Remembered> {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}')
    return saved && typeof saved === 'object' ? { ...saved } : {}
  } catch {
    return {}
  }
}

export function startBrainTab(tabId: string, shell: string): void {
  if (brainTab(tabId)) {
    return
  }
  const session = brainTabSession(shell)
  const start = session ? { ...FRESH, view: 'activity' as const, session } : FRESH
  const remembered = rememberedTabs()[tabId]
  useBrainTabs.setState({
    [tabId]: { ...start, ...remembered, graph: { ...GRAPH_START, ...remembered?.graph } }
  })
}

export function patchBrainTab(tabId: string, changes: Partial<BrainTabState>): void {
  const now = brainTab(tabId)
  if (!now) {
    return
  }
  const next = { ...now, ...changes }
  useBrainTabs.setState({ [tabId]: next })
  const kept = ({ view, kind, chosen, activity, graph, draft }: BrainTabState): string =>
    JSON.stringify({ view, kind, chosen, activity, graph, draft })
  if (kept(now) === kept(next)) {
    return
  }
  const { [tabId]: _previous, ...others } = rememberedTabs()
  const rest = Object.fromEntries(Object.entries(others).slice(1 - MAX_REMEMBERED))
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...rest, [tabId]: JSON.parse(kept(next)) }))
  } catch {
    // Only the next launch depends on this.
  }
}

const ENTRIES: ReadonlySet<BrainView> = new Set(['library', 'graph'])

/** Another screen; the ones about entries keep the one that is open. */
export function showView(tabId: string, view: BrainView): void {
  const now = brainTab(tabId)
  const keeps = now && ENTRIES.has(now.view) && ENTRIES.has(view)
  patchBrainTab(tabId, { view, ...(keeps ? {} : { chosen: null, query: '' }) })
}

export const showSession = (tabId: string, session: string | null): void =>
  patchBrainTab(tabId, { view: 'activity', activity: 'used', session, chosen: null })

// ---- What the engine answers

/** Goes up whenever notes or uses changed anywhere. */
const useRevision = create<{ revision: number }>(() => ({ revision: 0 }))
export const brainChanged = (): void =>
  useRevision.setState(({ revision }) => ({ revision: revision + 1 }))

// Agents at work change something many times a second; the screen follows about once.
const CALM_MS = 1000
let listeners = 0
let stop: (() => void) | undefined
let timer: ReturnType<typeof setTimeout> | undefined

/** Follows changes while at least one Brain tab exists; hidden ones ask again once they are seen. */
export function followBrain(): () => void {
  if (listeners++ === 0) {
    stop = window.api.glidebox?.brain.onChanged(() => {
      timer ??= setTimeout(() => {
        timer = undefined
        brainChanged()
      }, CALM_MS)
    })
  }
  return () => {
    if (--listeners === 0) {
      stop?.()
      clearTimeout(timer)
      timer = undefined
    }
  }
}

type Answer = { value?: unknown; error?: string; revision: number }

const MAX_ANSWERS = 120
const answers = new Map<string, Answer>()
const readers = new Set<() => void>()
const readAnswers = (reader: () => void): (() => void) => {
  readers.add(reader)
  return () => readers.delete(reader)
}

/** Bounded, so a long session of reading does not keep every page. */
function keep(key: string, answer: Answer): void {
  // A slow answer from before a change must not replace the one from after it.
  if ((answers.get(key)?.revision ?? 0) > answer.revision) {
    return
  }
  answers.delete(key)
  answers.set(key, answer)
  const [oldest] = answers.keys()
  if (answers.size > MAX_ANSWERS && oldest !== undefined) {
    answers.delete(oldest)
  }
  readers.forEach((reader) => reader())
}

export type Asked<T> = { value: T | undefined; error: string | null; again: () => void }

/**
 * What the engine says to one question. It asks again after a change while `live`, and the last answer stays on
 * screen until the next one is there. `key` names the question; null asks nothing.
 */
export function useAsk<T>(key: string | null, ask: () => Promise<T>, live: boolean): Asked<T> {
  const revision = useRevision((state) => state.revision)
  const answer = useSyncExternalStore(readAnswers, () =>
    key === null ? undefined : answers.get(key)
  )
  const askNow = useEffectEvent(ask)
  useEffect(() => {
    if (key === null || !live) {
      return
    }
    const known = answers.get(key)
    if (known && known.revision === revision && known.error === undefined) {
      return
    }
    askNow()
      .then((value): Answer => {
        const same = known && JSON.stringify(known.value) === JSON.stringify(value)
        return { value: same ? known.value : value, revision }
      })
      .catch((error): Answer => ({
        value: known?.value,
        error: extractIpcErrorMessage(error, 'The Brain did not answer.'),
        revision
      }))
      .then((next) => keep(key, next))
  }, [key, revision, live])
  return {
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: a key belongs to one question, so what is kept under it has that question's type.
    value: answer?.value as T | undefined,
    error: answer?.error ?? null,
    again: brainChanged
  }
}

/** The engine. Only drawn where `brainIsHere`, so it is always there. */
export const brain = (): NonNullable<Window['api']['glidebox']>['brain'] => {
  const api = window.api.glidebox?.brain
  if (!api) {
    throw new Error('The Brain is not part of this app.')
  }
  return api
}
