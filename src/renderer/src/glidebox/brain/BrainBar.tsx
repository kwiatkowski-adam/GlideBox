import {
  Activity,
  CalendarRange,
  ChevronDown,
  Ellipsis,
  FolderGit2,
  Inbox,
  LayoutDashboard,
  Library,
  Plus,
  Search,
  Waypoints,
  X
} from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { isImeOwnedKeyboardEvent } from '@/lib/text-input/ime/ime-composition-keyboard-event'
import { useAppStore } from '@/store/index'
import { reportFailure } from '../files/file-browser-tabs'
import { focusFileList } from '../files/file-list-focus'
import { useOverview, useTab, writeNote } from './brain-actions'
import { brain, BRAIN_VIEWS, patchBrainTab, showView, type BrainView } from './brain-state'
import { count, rove, Tool } from './BrainParts'

export const VIEWS: Record<BrainView, { label: string; Icon: typeof Library }> = {
  overview: { label: 'Overview', Icon: LayoutDashboard },
  library: { label: 'Library', Icon: Library },
  review: { label: 'Review', Icon: Inbox },
  graph: { label: 'Graph', Icon: Waypoints },
  timeline: { label: 'Timeline', Icon: CalendarRange },
  activity: { label: 'Activity', Icon: Activity },
  projects: { label: 'Projects', Icon: FolderGit2 },
  check: { label: 'Review', Icon: Inbox }
}
/** Screens where the search field works on what is there; elsewhere it leads to the Library. */
const SEARCHED: ReadonlySet<BrainView> = new Set(['library', 'graph'])

/** `room`: names on every screen's button, only on the open one, or one menu for all. */
export function BrainBar({
  on,
  room
}: {
  /** Whether agents use the Brain. */
  on: boolean
  room: 'all' | 'some' | 'menu'
}): React.JSX.Element {
  const tab = useTab()
  const { tabId, state } = tab
  const waiting = useOverview().value?.review ?? 0
  const badge = (view: BrainView): React.JSX.Element | null =>
    view === 'review' && waiting > 0 ? <b>{count(waiting)}</b> : null
  return (
    <div className="gbf-bar">
      {room === 'menu' ? (
        <ViewMenu badge={badge} />
      ) : (
        <div className="gbb-views" role="tablist" aria-label="Screens" onKeyDown={rove}>
          {BRAIN_VIEWS.map((view, i) => {
            const { label, Icon } = VIEWS[view]
            const open = state.view === view || (view === 'review' && state.view === 'check')
            const named = room === 'all' || open
            return (
              <button
                key={view}
                type="button"
                role="tab"
                aria-selected={open}
                tabIndex={open ? 0 : -1}
                aria-label={label}
                title={`${label} (${i + 1})`}
                onClick={() => showView(tabId, view)}
              >
                <Icon aria-hidden />
                {named ? label : null}
                {badge(view)}
              </button>
            )
          })}
        </div>
      )}
      <span className="gbg-space" />
      {on || state.view === 'overview' ? null : (
        <button
          type="button"
          className="gbb-chip"
          title="Agents do not use the Brain. Open the Overview to turn it on."
          onClick={() => showView(tabId, 'overview')}
        >
          Brain off
        </button>
      )}
      <SearchField small={room === 'menu'} />
      <Tool label="New note (n)" onClick={() => void writeNote(tab)}>
        <Plus />
      </Tool>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Tool label="More">
            <Ellipsis />
          </Tool>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={() => void brain().reveal().catch(reportFailure)}>
            Show folder
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onSelect={() => {
              const app = useAppStore.getState()
              app.openSettingsPage()
              app.openSettingsTarget({ pane: 'layout', repoId: null })
            }}
          >
            Brain settings
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}

function ViewMenu({
  badge
}: {
  badge: (view: BrainView) => React.JSX.Element | null
}): React.JSX.Element {
  const { tabId, state } = useTab()
  const { label, Icon } = VIEWS[state.view]
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button type="button" className="gbb-view-menu">
          <Icon aria-hidden />
          {label}
          {badge(state.view)}
          <ChevronDown aria-hidden />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        {BRAIN_VIEWS.map((view) => {
          const { label: name, Icon: Sign } = VIEWS[view]
          return (
            <DropdownMenuItem key={view} onSelect={() => showView(tabId, view)}>
              <Sign />
              {name}
              {badge(view)}
            </DropdownMenuItem>
          )
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function SearchField({ small }: { small: boolean }): React.JSX.Element {
  const { tabId, state } = useTab()
  return (
    <label className="gbf-search" data-small={small && !state.query ? '' : undefined}>
      <Search aria-hidden />
      <input
        aria-label="Search the Brain"
        placeholder="Search"
        dir="auto"
        value={state.query}
        onChange={(event) => {
          const query = event.target.value
          const view = SEARCHED.has(state.view) ? state.view : 'library'
          if (view !== state.view) {
            showView(tabId, view)
          }
          patchBrainTab(tabId, { query, match: -1 })
        }}
        onKeyDown={(event) => {
          if (isImeOwnedKeyboardEvent(event)) {
            return
          }
          if (event.key === 'Enter' && state.view === 'graph' && state.query) {
            event.preventDefault()
            event.stopPropagation()
            patchBrainTab(tabId, { match: state.match + 1 })
            return
          }
          if (event.key === 'Escape') {
            patchBrainTab(tabId, { query: '' })
          }
          if (event.key === 'Escape' || event.key === 'Enter') {
            event.stopPropagation()
            event.currentTarget.blur()
            focusFileList(tabId)
          }
        }}
      />
      {state.query ? (
        <button
          type="button"
          aria-label="Clear search"
          onClick={() => patchBrainTab(tabId, { query: '', match: -1 })}
        >
          <X aria-hidden />
        </button>
      ) : (
        <kbd>/</kbd>
      )}
    </label>
  )
}
