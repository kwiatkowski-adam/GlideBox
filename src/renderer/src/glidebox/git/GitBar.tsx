import { isImeOwnedKeyboardEvent } from '@/lib/text-input/ime/ime-composition-keyboard-event'
import {
  Inbox,
  PanelRight,
  RefreshCw,
  Route,
  Search,
  SlidersHorizontal,
  Table2
} from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import type { GitView } from '../../../../shared/glidebox/git-tab'
import { saveSetting } from '../files/file-browser-commands'
import { focusFileList } from '../files/file-list-focus'
import { BarButton } from '../files/FileToolbar'
import { useGlideboxSetting } from '../glidebox-store'
import { addFolder } from './git-openers'
import { patchGitTab, type GitTabState } from './git-state'

const VIEWS: readonly { view: GitView; label: string; Icon: typeof Inbox }[] = [
  { view: 'inbox', label: 'Inbox (1)', Icon: Inbox },
  { view: 'table', label: 'Table (2)', Icon: Table2 },
  { view: 'tracks', label: 'Tracks (3)', Icon: Route }
]

export function ViewSwitch({ tabId, view }: { tabId: string; view: GitView }): React.JSX.Element {
  return (
    <div className="gbf-switch" role="radiogroup" aria-label="View">
      {VIEWS.map(({ view: own, label, Icon }) => (
        <BarButton
          key={own}
          label={label}
          role="radio"
          aria-checked={own === view}
          onClick={() => {
            patchGitTab(tabId, { view: own })
            focusFileList(tabId)
          }}
        >
          <Icon />
        </BarButton>
      ))}
    </div>
  )
}

export function RefreshButton({
  spinning,
  onClick
}: {
  spinning: boolean
  onClick: () => void
}): React.JSX.Element {
  return (
    <BarButton label="Look again (r)" data-spinning={spinning ? '' : undefined} onClick={onClick}>
      <RefreshCw />
    </BarButton>
  )
}

/** The bar above all repos. */
export function ReposBar({
  tabId,
  state,
  view,
  narrow,
  hasPane,
  count,
  news,
  refreshing,
  refresh
}: {
  tabId: string
  state: GitTabState
  view: GitView
  narrow: boolean
  /** Whether this view has a side panel, and the split has room for it. */
  hasPane: boolean
  count: number
  news: number
  refreshing: boolean
  refresh: () => void
}): React.JSX.Element {
  const beside = useGlideboxSetting<boolean>('git.away')
  const github = useGlideboxSetting<boolean>('git.github')
  const show = (away: boolean): void => {
    patchGitTab(tabId, { away })
    focusFileList(tabId)
  }
  return (
    <div className="gbf-bar">
      <div className="gbg-seg" role="tablist" aria-label="What to show">
        {(
          [
            [false, 'Repos', count],
            [true, narrow ? 'Away' : 'Since you were away', news]
          ] as const
        ).map(([away, label, n]) => (
          <button
            key={label}
            type="button"
            role="tab"
            tabIndex={-1}
            aria-selected={state.away === away}
            onClick={() => show(away)}
          >
            {label}
            {n > 0 ? <b>{n}</b> : null}
          </button>
        ))}
      </div>
      <span className="gbg-space" />
      <label className="gbf-search" data-small={narrow && !state.query ? '' : undefined}>
        <Search aria-hidden />
        <input
          aria-label="Search repos"
          placeholder="Search repos"
          value={state.query}
          onChange={(event) => patchGitTab(tabId, { query: event.target.value, away: false })}
          onKeyDown={(event) => {
            if (isImeOwnedKeyboardEvent(event)) {
              return
            }
            if (event.key === 'Escape') {
              patchGitTab(tabId, { query: '' })
            }
            if (event.key === 'Escape' || event.key === 'Enter') {
              event.currentTarget.blur()
              focusFileList(tabId)
            }
          }}
        />
        {state.query ? null : <kbd>/</kbd>}
      </label>
      <ViewSwitch tabId={tabId} view={view} />
      <RefreshButton spinning={refreshing} onClick={refresh} />
      {!hasPane ? null : (
        <BarButton
          label={beside ? 'Hide the side panel' : 'Show the side panel'}
          aria-pressed={beside}
          onClick={() => saveSetting({ 'git.away': !beside })}
        >
          <PanelRight />
        </BarButton>
      )}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <BarButton label="Git options">
            <SlidersHorizontal />
          </BarButton>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={() => void addFolder()}>
            Add a folder with repos…
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuCheckboxItem
            checked={github}
            onCheckedChange={(checked) => {
              saveSetting({ 'git.github': checked === true })
              setTimeout(refresh, 100)
            }}
          >
            Ask GitHub every minute
          </DropdownMenuCheckboxItem>
          <DropdownMenuItem onSelect={() => saveSetting({ 'git.hidden': null })}>
            Show hidden repos again
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}
