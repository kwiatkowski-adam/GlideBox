import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useConfirmationDialog } from '@/components/dismiss/confirmation/confirmation-dialog-context'
import { getTranslatedExecutionHostLabel } from '@/runtime/hosts/display/execution-host-label'
import { getExecutionHostIdForWorktree } from '@/lib/workspace/ownership/worktree-runtime-owner'
import { appStoreActions } from '@/store/actions'
import { useAppStoreFields } from '@/store/use-app-store-keys'
import { workspaceOwnerKeys } from '@/lib/workspace/ownership/worktree-runtime-owner-state'
import { saveSetting } from '../files/file-browser-commands'
import { focusFileList, focusNewFileList } from '../files/file-list-focus'
import { useWorkspaceRoot } from '../files/use-entry-marks'
import { useGlideboxSetting } from '../glidebox-store'
import { ActivityView } from './ActivityView'
import { choose, isChanged, mayLeave, TabContext, writeNote, type Tab } from './brain-actions'
import {
  BRAIN_VIEWS,
  brainChanged,
  followBrain,
  patchBrainTab,
  showView,
  startBrainTab,
  useBrainTabs,
  type BrainTabState,
  type BrainView
} from './brain-state'
import { brainIsHere } from './brain-tabs'
import { BrainBar } from './BrainBar'
import { Empty } from './BrainParts'
import type { BrainTabProps } from './BrainTabOr'
import { CheckView } from './CheckView'
import { SidePage } from './EntryPage'
import { GraphView } from './GraphView'
import { LibraryView } from './LibraryView'
import { OverviewView } from './OverviewView'
import { ProjectsView } from './ProjectsView'
import { ReviewView } from './ReviewView'
import { TimelineView } from './TimelineView'
import '../files/file-browser.css'
import '../git/git-tab.css'
import './brain-tab.css'

const NARROW = 720
const ROOM_FOR_NAMES = 1080

const SCREENS: Record<BrainView, () => React.JSX.Element> = {
  overview: OverviewView,
  library: LibraryView,
  review: ReviewView,
  graph: GraphView,
  timeline: TimelineView,
  activity: ActivityView,
  projects: ProjectsView,
  check: CheckView
}

export default function BrainTab({
  shell,
  ...props
}: BrainTabProps & { shell: string }): React.JSX.Element {
  const { tabId, worktreeId } = props
  const state = useBrainTabs((all) => all[tabId])
  useEffect(() => startBrainTab(tabId, shell), [tabId, shell])
  useEffect(() => {
    appStoreActions.updateTabTitle(tabId, 'Brain')
  }, [tabId])
  const cwd = useWorkspaceRoot(worktreeId)
  const host = useAppStoreFields(workspaceOwnerKeys, (app) =>
    getExecutionHostIdForWorktree(app, worktreeId)
  )
  if (!brainIsHere()) {
    return <Alone title="The Brain is part of the desktop app." />
  }
  if (host !== 'local') {
    return (
      <Alone title={`This workspace runs on ${getTranslatedExecutionHostLabel(host)}.`}>
        <p>Its Brain is there too, and this tab shows only this computer’s.</p>
      </Alone>
    )
  }
  if (!cwd) {
    return <Alone title="Open a project to see its Brain." />
  }
  return state ? <Shown {...props} cwd={cwd} state={state} /> : <div className="gbf gbb" />
}

const Alone = ({
  title,
  children
}: {
  title: string
  children?: React.ReactNode
}): React.JSX.Element => (
  <div className="gbf gbb">
    <Empty title={title}>{children}</Empty>
  </div>
)

function Shown({
  tabId,
  worktreeId,
  isVisible,
  cwd,
  state
}: BrainTabProps & { cwd: string; state: BrainTabState }): React.JSX.Element {
  const confirm = useConfirmationDialog()
  const live = useOnScreen(isVisible)
  const root = useRef<HTMLDivElement | null>(null)
  const width = useWidth(root)
  const narrow = width > 0 && width < NARROW
  const tab = useMemo<Tab>(
    () => ({ tabId, worktreeId, cwd, live, state, narrow, confirm }),
    [tabId, worktreeId, cwd, live, state, narrow, confirm]
  )
  useEffect(followBrain, [])
  useEffect(() => focusNewFileList(tabId), [tabId])
  const on = useGlideboxSetting<boolean>('brain.on')
  // What had the keyboard may be gone after a save, a decision or a way back; the tab itself takes over then.
  const hadFocus = useRef(false)
  useEffect(() => {
    if (hadFocus.current && live && document.activeElement === document.body) {
      focusFileList(tabId)
    }
  })
  const Screen = SCREENS[state.view]
  const page = state.draft !== null || (state.chosen !== null && state.view !== 'review')
  return (
    <TabContext.Provider value={tab}>
      <div
        ref={root}
        className="gbf gbb"
        data-glidebox-brain={tabId}
        data-glidebox-file-list={tabId}
        tabIndex={-1}
        onFocus={({ currentTarget, target }) => {
          hadFocus.current = true
          rememberRow(currentTarget, target)
        }}
        onBlur={({ relatedTarget }) => {
          if (relatedTarget && !root.current?.contains(relatedTarget)) {
            hadFocus.current = false
          }
        }}
        onKeyDown={(event) => brainKey(event, tab)}
      >
        <BrainBar on={on} room={narrow ? 'menu' : width >= ROOM_FOR_NAMES ? 'all' : 'some'} />
        {on || state.view !== 'overview' || page ? null : <Off />}
        <div className="gbf-body">
          {/* Kept while a page covers it, so the list is where it was on the way back. */}
          <main className="gbb-main" hidden={narrow && page}>
            <Screen key={state.view} />
          </main>
          {page ? (
            <aside className="gbb-side" data-full={narrow ? '' : undefined}>
              <SidePage />
            </aside>
          ) : null}
        </div>
      </div>
    </TabContext.Provider>
  )
}

function Off(): React.JSX.Element {
  return (
    <div className="gbb-off" role="status">
      <span>
        <b>The Brain is off.</b> Once it is on, agents search your skills, notes and docs, and save
        what they learn. Sessions that already run do not get it.
      </span>
      <button
        type="button"
        className="gbb-do"
        data-main
        onClick={() => {
          saveSetting({ 'brain.on': true })
          brainChanged()
        }}
      >
        Turn on
      </button>
    </div>
  )
}

/** The tab is shown and its window can be seen. */
function useOnScreen(isVisible: boolean): boolean {
  const [seen, setSeen] = useState(!document.hidden)
  useEffect(() => {
    const look = (): void => setSeen(!document.hidden)
    document.addEventListener('visibilitychange', look)
    return () => document.removeEventListener('visibilitychange', look)
  }, [])
  return isVisible && seen
}

function useWidth(ref: React.RefObject<HTMLElement | null>): number {
  const [width, setWidth] = useState(0)
  useLayoutEffect(() => {
    const element = ref.current
    if (!element) {
      return
    }
    const observer = new ResizeObserver(([entry]) => {
      // A hidden tab measures zero, which says nothing about its shape.
      if (entry.contentRect.width > 0) {
        setWidth(entry.contentRect.width)
      }
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [ref])
  return width
}

// ---- Keys

function brainKey(event: React.KeyboardEvent<HTMLElement>, tab: Tab): void {
  const { target, currentTarget, key } = event
  if (
    !(target instanceof HTMLElement) ||
    // Menus and dialogs are drawn elsewhere, but their keys pass here too.
    !currentTarget.contains(target) ||
    event.metaKey ||
    event.ctrlKey ||
    event.altKey ||
    target.closest('input:not([type=checkbox]), textarea, [contenteditable=true]')
  ) {
    return
  }
  const run = keyRun(currentTarget, key, tab)
  if (run) {
    event.preventDefault()
    event.stopPropagation()
    run()
  }
}

function keyRun(root: HTMLElement, key: string, tab: Tab): (() => void) | null {
  const view = BRAIN_VIEWS[Number(key) - 1]
  if (view) {
    return () => showView(tab.tabId, view)
  }
  switch (key) {
    case '/':
      return () => root.querySelector<HTMLInputElement>('.gbf-search input')?.focus()
    case 'n':
      return () => void writeNote(tab)
    case 'ArrowDown':
    case 'ArrowUp':
      return () => step(root, key === 'ArrowDown' ? 1 : -1, tab)
    case 'Escape':
      return back(tab)
    default:
      return null
  }
}

/** One thing closer to the start of the screen; null when there is nothing left to close. */
function back(tab: Tab): (() => void) | null {
  const { tabId, state } = tab
  const close = (changes: Partial<BrainTabState>) => () => {
    patchBrainTab(tabId, changes)
    focusFileList(tabId)
  }
  if (state.draft) {
    return () =>
      void mayLeave(tab).then((yes) => {
        if (yes) {
          close({ draft: null })()
        }
      })
  }
  if (state.chosen) {
    return close({ chosen: null })
  }
  if (state.view === 'activity' && (state.session || state.change)) {
    return close({ session: null, change: null })
  }
  if (state.view === 'projects' && state.project) {
    return close({ project: null })
  }
  return state.query ? close({ query: '' }) : null
}

const ROWS =
  '.gbb-main:not([hidden]) [data-ref], .gbb-main:not([hidden]) [role=option]:not(:disabled)'
const rowsOf = (root: HTMLElement): HTMLElement[] => [...root.querySelectorAll<HTMLElement>(ROWS)]

/** Where the keyboard was last in each tab's list: that row and the one after it. */
const places = new WeakMap<HTMLElement, (string | undefined)[]>()

function rememberRow(root: HTMLElement, target: HTMLElement): void {
  const rows = rowsOf(root)
  const at = rows.indexOf(target)
  if (at !== -1) {
    places.set(root, [rows[at].dataset.ref, (rows[at + 1] ?? rows[at - 1])?.dataset.ref])
  }
}

/** Moves through the rows of the list. With room for a page beside it, the row's page follows. */
function step(root: HTMLElement, by: 1 | -1, tab: Tab): void {
  const rows = rowsOf(root)
  const now = rows.findIndex(
    (row) => row === document.activeElement || row.getAttribute('aria-selected') === 'true'
  )
  // After a page was closed or a note deleted, on from where the list was left.
  const left = places.get(root)?.flatMap((ref) => {
    const at = ref === undefined ? -1 : rows.findIndex((row) => row.dataset.ref === ref)
    return at === -1 ? [] : [at]
  })[0]
  const next = rows[now === -1 ? (left ?? 0) : now + by]
  if (!next) {
    return
  }
  next.focus()
  const { ref } = next.dataset
  if (ref && !tab.narrow && !isChanged(tab.state.draft)) {
    void choose(tab, ref)
  }
}
