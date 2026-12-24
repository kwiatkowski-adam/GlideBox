import { createContext, useContext } from 'react'
import { toast } from 'sonner'
import type { ConfirmationDialogContextValue } from '@/components/dismiss/confirmation/confirmation-dialog-context'
import type {
  BrainItem,
  BrainNote,
  BrainOverview,
  BrainProject,
  BrainStats,
  BrainUse
} from '../../../../shared/glidebox/brain/brain-types'
import { reportFailure } from '../files/file-browser-tabs'
import {
  brain,
  brainChanged,
  brainTab,
  patchBrainTab,
  useAsk,
  type Asked,
  type BrainTabState,
  type NoteDraft
} from './brain-state'

/** The same use keeps its key when newer ones come in above it. */
export const keyOfUse = ({ at, session, action, refs }: BrainUse): string =>
  `${at} ${session} ${action} ${refs.join(' ')}`

export type Tab = {
  tabId: string
  worktreeId: string
  /** The workspace folder; it decides which project and docs are seen. */
  cwd: string
  /** On screen now. A hidden tab asks nothing. */
  live: boolean
  state: BrainTabState
  /** Room for a list or a page, not for both. */
  narrow: boolean
  confirm: ConfirmationDialogContextValue
}

export const TabContext = createContext<Tab | null>(null)

export function useTab(): Tab {
  const tab = useContext(TabContext)
  if (!tab) {
    throw new Error('Only inside a Brain tab.')
  }
  return tab
}

// ---- What most screens ask

export function useOverview(): Asked<BrainOverview> {
  const { cwd, live } = useTab()
  return useAsk(`overview ${cwd}`, () => brain().overview(cwd), live)
}

export function useItems(): Asked<BrainItem[]> {
  const { cwd, live } = useTab()
  return useAsk(`items ${cwd}`, () => brain().items(cwd), live)
}

export function useStats(): Asked<BrainStats> {
  const { cwd, live } = useTab()
  return useAsk(`stats ${cwd}`, () => brain().stats(cwd), live)
}

// ---- Notes

export const noteId = (ref: string): string => ref.replace(/^note:/, '')

const written = ({ title, description, kind, body }: NoteDraft): string =>
  JSON.stringify([title, description, kind, body])
export const isChanged = (draft: NoteDraft | null): boolean =>
  draft !== null && written(draft) !== draft.start

/** False when there is unsaved text and the person wants to keep it. */
export async function mayLeave({ tabId, confirm }: Tab): Promise<boolean> {
  const draft = brainTab(tabId)?.draft ?? null
  if (!isChanged(draft)) {
    return true
  }
  return confirm({
    title: 'Discard the text you have not saved?',
    description: draft?.title ? `“${draft.title}” has changes that are not saved.` : undefined,
    confirmLabel: 'Discard',
    confirmVariant: 'destructive'
  })
}

export async function choose(tab: Tab, chosen: string | null): Promise<void> {
  if (await mayLeave(tab)) {
    patchBrainTab(tab.tabId, { chosen, draft: null })
  }
}

export async function writeNote(tab: Tab, start: Partial<NoteDraft> = {}): Promise<void> {
  if (!(await mayLeave(tab))) {
    return
  }
  const draft: NoteDraft = {
    title: '',
    description: '',
    kind: 'fact',
    body: '',
    evidence: null,
    ...start,
    start: ''
  }
  // A title that came from a search is not work that could be lost.
  patchBrainTab(tab.tabId, { draft: { ...draft, start: written(draft) } })
}

/** The folder of the project a note belongs to: the engine changes a note only from there. */
export function rootOf(
  id: string,
  projects: readonly BrainProject[] | undefined
): string | undefined {
  return projects?.find((project) => id.startsWith(`${project.id}/`))?.root
}

export async function editNote(tab: Tab, note: BrainNote): Promise<void> {
  const { title, description, kind, body, evidence, id } = note
  const { projects } = await brain().overview(tab.cwd)
  const root = rootOf(id, projects)
  await writeNote(tab, { title, description, kind, body, evidence, update: id, root })
}

export async function saveDraft(tab: Tab, draft: NoteDraft): Promise<void> {
  const { title, description, kind, body, evidence, update, everywhere, root } = draft
  let note = await brain().save(
    root ?? tab.cwd,
    { title, description, kind, body, ...(evidence ? { evidence } : {}) },
    update
  )
  if (everywhere && !update) {
    note = (await brain().decide(note.id, 'share')) ?? note
  }
  patchBrainTab(tab.tabId, { draft: null, chosen: `note:${note.id}` })
  brainChanged()
}

/** Says what was done, with the way back. `id` is where the change is on record. */
async function doneWithUndo(text: string, id: string): Promise<void> {
  const [change] = await brain().history(id)
  toast(text, {
    action: change
      ? { label: 'Undo', onClick: () => void undo(change.id).catch(reportFailure) }
      : undefined
  })
}

export async function undo(change: string): Promise<void> {
  await brain().undo(change)
  brainChanged()
  toast('Undone')
}

export async function removeNote(tab: Tab, id: string, title: string): Promise<void> {
  try {
    await brain().remove(id)
    if (brainTab(tab.tabId)?.chosen === `note:${id}`) {
      patchBrainTab(tab.tabId, { chosen: null })
    }
    brainChanged()
    await doneWithUndo(`Deleted “${title}”`, id)
  } catch (error) {
    reportFailure(error)
  }
}

/** `cwd`: where the file that proves the note is read, when the note belongs to that project. */
export async function stillTrue(id: string, cwd: string): Promise<void> {
  try {
    await brain().confirm(id, cwd)
    brainChanged()
    await doneWithUndo('Marked as checked today', id)
  } catch (error) {
    reportFailure(error)
  }
}

export const recordId = (ref: string): string => ref.replace(/^record:/, '')

export async function acceptRecord({ cwd }: Tab, id: string): Promise<void> {
  try {
    await brain().acceptRecord(cwd, id)
    brainChanged()
    toast('Agents in this project can read it now')
  } catch (error) {
    reportFailure(error)
  }
}

export async function removeRecord(
  { cwd, tabId, confirm }: Tab,
  id: string,
  title: string
): Promise<void> {
  const sure = await confirm({
    title: `Delete “${title}”?`,
    description: 'Summaries of earlier work have no history, so this cannot be undone.',
    confirmLabel: 'Delete',
    confirmVariant: 'destructive'
  })
  if (!sure) {
    return
  }
  try {
    await brain().removeRecord(cwd, id)
    if (brainTab(tabId)?.chosen === `record:${id}`) {
      patchBrainTab(tabId, { chosen: null })
    }
    brainChanged()
  } catch (error) {
    reportFailure(error)
  }
}

const SAID = {
  accept: 'Agents in its project can read it now',
  share: 'Agents in every project can read it now',
  decline: 'Declined'
} as const

/** The note after the decision; `undefined` when it did not work. */
export async function decide(
  note: BrainNote,
  decision: keyof typeof SAID
): Promise<BrainNote | null | undefined> {
  try {
    const after = await brain().decide(note.id, decision)
    brainChanged()
    const kept = decision === 'decline' && after ? 'It stays in its project' : SAID[decision]
    await doneWithUndo(kept, after?.id ?? note.id)
    return after
  } catch (error) {
    reportFailure(error)
    return undefined
  }
}

export async function shareNote(tab: Tab, note: BrainNote): Promise<void> {
  const after = await decide(note, 'share')
  if (after) {
    patchBrainTab(tab.tabId, { chosen: `note:${after.id}` })
  }
}
