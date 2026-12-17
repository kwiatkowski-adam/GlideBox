import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useConfirmationDialog } from '@/components/dismiss/confirmation/confirmation-dialog-context'
import { installWindowVisibilityInterval } from '@/lib/window-activity/window-visibility-interval'
import { useAppStoreEntry } from '@/store/use-app-store-keys'
import { useAppStore } from '@/store/index'
import { fileName } from '../../../../shared/glidebox/file-browser'
import { isGitTabShell } from '../../../../shared/glidebox/git-tab'
import { focusFileList, focusNewFileList } from '../files/file-list-focus'
import { reportFailure } from '../files/file-browser-tabs'
import { useWorkspaceRoot } from '../files/use-entry-marks'
import { useGlideboxSetting } from '../glidebox-store'
import { act } from './git-commands'
import { gitKey } from './git-keys'
import { sortOut, type GitTab as Tab } from './git-openers'
import { groupRows, useAway, useRows, type Row } from './git-rows'
import {
  closeRepo,
  fetchMoved,
  loadDetails,
  loadHub,
  loadRepos,
  refreshAll,
  startGitTab,
  useGit,
  useGitTabs,
  viewOf,
  workspaces,
  type GitTabState
} from './git-state'
import { ReposBar } from './GitBar'
import type { OpenRepoProps } from './open-repo'
import { describe, OpenRepoBar } from './OpenRepoBar'
import { OpenRepoTracks } from './OpenRepoTracks'
import { OpenRepoInbox, OpenRepoTable } from './OpenRepoViews'
import { AwayPane, RepoPane } from './RepoPane'
import { RepoInbox, RepoTable, RepoTracks } from './RepoViews'
import '../files/file-browser.css'
import './git-tab.css'

const NARROW = 720
const ROOM_FOR_PANE = 900
const DETAILS_MS = 3000
const HUB_MS = 60_000

type Props = { tabId: string; worktreeId: string; isVisible: boolean }

/** A terminal tab that is really a Git tab shows that instead of a terminal. */
export function GitTabOr({ children, ...props }: Props & { children: React.ReactNode }) {
  const shell = useAppStoreEntry(
    'tabsByWorktree',
    props.worktreeId,
    (tabs) => tabs?.find((tab) => tab.id === props.tabId)?.shellOverride
  )
  return shell && isGitTabShell(shell) ? <GitTab {...props} shell={shell} /> : <>{children}</>
}

function GitTab({ shell, ...props }: Props & { shell: string }): React.JSX.Element {
  const { tabId } = props
  const state = useGitTabs((all) => all[tabId])
  useEffect(() => startGitTab(tabId, shell), [tabId, shell])
  const repo = state?.repo
  useEffect(() => {
    useAppStore.getState().updateTabTitle(tabId, repo ? fileName(repo) : 'Git')
  }, [tabId, repo])
  return state ? <Shown {...props} state={state} /> : <div className="gbf gbg" />
}

/** Looks at the repos while a Git tab is on screen, and at GitHub once a minute. */
function useLooking(tabId: string, workspace: string, shown: boolean, repo: string | null): void {
  const seconds = useGlideboxSetting<number>('git.refresh')
  const folders = useGlideboxSetting<string>('git.folders')
  useEffect(() => {
    if (!shown) {
      return
    }
    if (workspace) {
      workspaces.set(tabId, workspace)
    }
    const stopRepos = installWindowVisibilityInterval({
      run: () => void loadRepos().catch(reportFailure),
      intervalMs: seconds * 1000,
      slowWhileUnfocused: true
    })
    const stopHub = installWindowVisibilityInterval({
      run: () =>
        void loadHub()
          .then(fetchMoved)
          .catch(() => {}),
      intervalMs: HUB_MS,
      slowWhileUnfocused: true
    })
    return () => {
      workspaces.delete(tabId)
      stopRepos()
      stopHub()
    }
  }, [tabId, workspace, shown, seconds, folders])
  useEffect(() => {
    if (!shown || !repo) {
      return
    }
    return installWindowVisibilityInterval({
      run: () => void loadDetails(repo),
      intervalMs: DETAILS_MS,
      slowWhileUnfocused: true
    })
  }, [shown, repo])
}

function Shown({
  tabId,
  worktreeId,
  isVisible,
  state
}: Props & { state: GitTabState }): React.JSX.Element {
  const confirm = useConfirmationDialog()
  const tab = useMemo<Tab>(() => ({ tabId, worktreeId, confirm }), [tabId, worktreeId, confirm])
  const workspace = useWorkspaceRoot(worktreeId) ?? ''
  const { repo, away } = state
  useLooking(tabId, workspace, isVisible, repo)
  useGlideboxSetting<string>('git.view')
  const view = viewOf(state)
  const { all, rows } = useRows(repo ? '' : state.query, workspace)
  // The arrow keys go through the rows as they are on screen.
  const ordered = useMemo(
    () =>
      view === 'tracks'
        ? rows
        : groupRows(view === 'table' ? rows : inboxOrder(rows)).flatMap((group) => group.rows),
    [rows, view]
  )
  const shownRows = view === 'inbox' ? inboxOrder(rows) : ordered
  const cursor = shownRows.find(({ id }) => id === state.cursor) ?? shownRows[0]
  const loaded = useGit((git) => git.repos !== null)
  const news = useAway()
  const [refreshing, setRefreshing] = useState(false)
  const refresh = (): void => {
    setRefreshing(true)
    void Promise.all([refreshAll(true), repo ? act(repo, { do: 'fetch' }) : null])
      .catch(reportFailure)
      .finally(() => setRefreshing(false))
  }

  const root = useRef<HTMLDivElement | null>(null)
  const [width, setWidth] = useState(0)
  useLayoutEffect(() => {
    const element = root.current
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
  }, [])
  useEffect(() => focusNewFileList(tabId), [tabId])
  const narrow = width > 0 && width < NARROW
  const hasPane = width >= ROOM_FOR_PANE && view !== 'tracks' && !away
  const pane = useGlideboxSetting<boolean>('git.away') && hasPane

  const list = { tab, rows: shownRows, cursor: cursor?.id, narrow }
  return (
    <div
      ref={root}
      className="gbf gbg"
      data-glidebox-git={tabId}
      tabIndex={-1}
      onFocus={(event) => {
        if (event.target === event.currentTarget) {
          focusFileList(tabId)
        }
      }}
      onMouseDown={(event) => {
        // A button may be gone once it has done its work, and would take the keyboard with it.
        if (event.target instanceof Element && event.target.closest('button')) {
          event.preventDefault()
          if (!event.currentTarget.contains(document.activeElement)) {
            focusFileList(tabId)
          }
        }
      }}
      onKeyDown={(event) => gitKey(event, { tab, state, rows: shownRows, row: cursor, refresh })}
    >
      {repo ? (
        <OpenRepo
          tab={tab}
          repo={repo}
          state={state}
          row={all.find(({ id }) => id === repo)}
          narrow={narrow}
          refresh={refresh}
        />
      ) : (
        <>
          <ReposBar
            tabId={tabId}
            state={state}
            view={view}
            narrow={narrow}
            hasPane={hasPane}
            count={all.length}
            news={news.length}
            refreshing={refreshing}
            refresh={refresh}
          />
          <div className="gbf-body">
            <div
              className="gbf-main"
              role="listbox"
              tabIndex={0}
              aria-label="Repos"
              data-glidebox-file-list={tabId}
            >
              {away ? (
                <AwayPane tab={tab} events={news} full />
              ) : rows.length === 0 ? (
                <p className="gbf-note gbf-scroll">
                  {!loaded
                    ? 'Looking for repos…'
                    : state.query
                      ? `No repo matches "${state.query}".`
                      : 'No repos yet. Add a project, or a folder with repos in the options above.'}
                </p>
              ) : view === 'table' ? (
                <RepoTable {...list} />
              ) : view === 'inbox' ? (
                <RepoInbox {...list} />
              ) : (
                <RepoTracks {...list} />
              )}
            </div>
            {pane ? (
              view === 'inbox' ? (
                <AwayPane tab={tab} events={news} />
              ) : view === 'table' && cursor ? (
                <RepoPane tab={tab} row={cursor} />
              ) : null
            ) : null}
          </div>
          {view === 'tracks' && !narrow && !away ? (
            <div className="gbg-keys">
              <span>
                <kbd>→</kbd>Move it one step on
              </span>
              <span>
                <kbd>↵</kbd>Open
              </span>
              <span>
                <kbd>/</kbd>Search
              </span>
            </div>
          ) : null}
        </>
      )}
    </div>
  )
}

const LEVELS = ['mac', 'waiting', 'fine', 'away']
const inboxOrder = (rows: Row[]): Row[] =>
  rows.toSorted((a, b) => LEVELS.indexOf(a.state.level) - LEVELS.indexOf(b.state.level))

function OpenRepo({
  tab,
  repo,
  state,
  row,
  narrow,
  refresh
}: {
  tab: Tab
  repo: string
  state: GitTabState
  row: Row | undefined
  narrow: boolean
  refresh: () => void
}): React.JSX.Element {
  const details = useGit((git) => git.details[repo])
  const error = useGit((git) => git.errors[repo])
  const view = viewOf(state)
  if (!details || error) {
    return (
      <div className="gbf-main" tabIndex={0} data-glidebox-file-list={tab.tabId}>
        <div className="gbf-note gbf-scroll">
          <p>{error || `Reading ${fileName(repo)}…`}</p>
          <button type="button" className="gbg-do" onClick={() => closeRepo(tab.tabId)}>
            All repos
          </button>
        </div>
      </div>
    )
  }
  const props: OpenRepoProps = {
    tab,
    repo,
    details,
    summary: row?.local ?? undefined,
    hub: row?.hub ?? null,
    cursor: state.cursor,
    narrow
  }
  const { operation } = details
  return (
    <>
      <OpenRepoBar {...props} view={view} refresh={refresh} />
      {operation ? (
        <div className="gbg-banner" role="status">
          <span>
            A {operation} is half done. Resolve the files in conflict and check them, then commit.
          </span>
          <button
            type="button"
            className="gbg-do"
            onClick={() => sortOut(tab, repo, describe(details, row?.local?.unpushed ?? 0))}
          >
            Sort out with Claude
          </button>
          <button
            type="button"
            className="gbg-do"
            onClick={() => {
              void tab
                .confirm({
                  title: `Stop the ${operation}?`,
                  description: `The repo goes back to how it was before the ${operation}. GlideBox keeps a copy of the files for 30 days.`,
                  confirmLabel: `Stop the ${operation}`,
                  confirmVariant: 'destructive'
                })
                .then((yes) => yes && act(repo, { do: 'stop', operation }))
            }}
          >
            Stop
          </button>
        </div>
      ) : null}
      <div
        className="gbf-main"
        role="listbox"
        tabIndex={0}
        aria-label={`Changes in ${fileName(repo)}`}
        data-glidebox-file-list={tab.tabId}
      >
        {view === 'table' ? (
          <OpenRepoTable {...props} section={state.section} />
        ) : view === 'inbox' ? (
          <OpenRepoInbox {...props} />
        ) : (
          <OpenRepoTracks {...props} />
        )}
      </div>
    </>
  )
}
