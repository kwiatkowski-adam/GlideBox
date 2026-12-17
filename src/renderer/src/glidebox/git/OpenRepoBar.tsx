import { ArrowLeft, ChevronDown, Ellipsis, GitBranch, Undo2 } from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { useConfirmationDialog } from '@/components/dismiss/confirmation/confirmation-dialog-context'
import { fileName } from '../../../../shared/glidebox/file-browser'
import type { GitView } from '../../../../shared/glidebox/git-tab'
import { openFileBrowser, openTerminalAt } from '../files/file-browser-tabs'
import { focusFileList } from '../files/file-list-focus'
import { BarButton } from '../files/FileToolbar'
import { useAppStore } from '@/store/index'
import { act, newBranch, publish, stash } from './git-commands'
import { hideRepo, openGraph, openPage, sortOut, workspaceOf } from './git-openers'
import { closeRepo, useGit } from './git-state'
import { RefreshButton, ViewSwitch } from './GitBar'
import type { OpenRepoProps } from './open-repo'

const MAX_BRANCHES = 60

export function OpenRepoBar(
  props: OpenRepoProps & { view: GitView; refresh: () => void }
): React.JSX.Element {
  const { tab, repo, details, summary, narrow, view, refresh } = props
  const busy = useGit((git) => git.busy[repo])
  const { undo, behind } = details
  const push = summary?.remote ? summary.unpushed : 0
  return (
    <div className="gbf-bar">
      <BarButton
        label="All repos (Esc)"
        onClick={() => {
          closeRepo(tab.tabId)
          focusFileList(tab.tabId)
        }}
      >
        <ArrowLeft />
      </BarButton>
      <b className="gbg-title">{fileName(repo)}</b>
      <BranchMenu {...props} />
      <span className="gbg-space" />
      {busy ? <span className="gbg-busy">{busy}…</span> : null}
      {narrow ? null : <ViewSwitch tabId={tab.tabId} view={view} />}
      <BarButton
        label={undo ? `Undo ${undo} (z)` : 'Nothing to undo'}
        disabled={!undo || Boolean(busy)}
        onClick={() => void act(repo, { do: 'undo' })}
      >
        <Undo2 />
      </BarButton>
      {narrow ? null : <RefreshButton spinning={busy === 'Fetching'} onClick={refresh} />}
      {summary && !summary.remote ? (
        <button
          type="button"
          className="gbg-do"
          data-main
          disabled={Boolean(busy) || !details.head}
          title={details.head ? undefined : 'Commit something first'}
          onClick={() => void publish(tab, repo)}
        >
          {narrow ? 'Back up' : 'Back up to GitHub'}
        </button>
      ) : (
        <>
          {behind > 0 || !narrow ? (
            <button
              type="button"
              className="gbg-do"
              data-main={behind > 0 && push === 0 ? '' : undefined}
              disabled={Boolean(busy) || !details.upstream}
              title={details.upstream ? 'Pull (p)' : 'This branch is not on GitHub yet'}
              onClick={() => void act(repo, { do: 'pull' })}
            >
              Pull{behind > 0 ? ` ${behind}` : ''}
            </button>
          ) : null}
          {push > 0 ? (
            <button
              type="button"
              className="gbg-do"
              data-main
              disabled={Boolean(busy)}
              title="Push (P)"
              onClick={() => void act(repo, { do: 'push' })}
            >
              Push {push}
            </button>
          ) : null}
        </>
      )}
      <MoreMenu {...props} />
    </div>
  )
}

function BranchMenu({ tab, repo, details }: OpenRepoProps): React.JSX.Element {
  const confirm = useConfirmationDialog()
  const local = new Set(details.branches.map(({ name }) => name))
  const remote = details.remoteBranches
    .filter((name) => !local.has(name.slice(name.indexOf('/') + 1)))
    .slice(0, MAX_BRANCHES)
  const to = (branch: string): void => void act(repo, { do: 'switch', branch })
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button type="button" tabIndex={-1} className="gbg-chip" title="Switch branch">
          <GitBranch aria-hidden />
          <span>{details.branch ?? 'No branch'}</span>
          <ChevronDown aria-hidden />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="max-h-96">
        <DropdownMenuItem onSelect={() => void newBranch({ ...tab, confirm }, repo)}>
          New branch…
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuRadioGroup value={details.branch ?? ''} onValueChange={to}>
          {details.branches.slice(0, MAX_BRANCHES).map(({ name }) => (
            <DropdownMenuRadioItem key={name} value={name}>
              {name}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
        {remote.length > 0 ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuLabel>Only on GitHub</DropdownMenuLabel>
            {remote.map((name) => (
              <DropdownMenuItem key={name} onSelect={() => to(name)}>
                {name}
              </DropdownMenuItem>
            ))}
          </>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function MoreMenu({ tab, repo, details, summary, hub }: OpenRepoProps): React.JSX.Element {
  const { tabId, worktreeId } = tab
  const beside = (): string | undefined =>
    useAppStore
      .getState()
      .unifiedTabsByWorktree[worktreeId]?.find(({ entityId }) => entityId === tabId)?.groupId
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <BarButton label="More">
          <Ellipsis />
        </BarButton>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem
          disabled={!summary?.remote}
          onSelect={() => void act(repo, { do: 'fetch' })}
        >
          Fetch
        </DropdownMenuItem>
        <DropdownMenuItem
          disabled={details.files.length === 0 || !details.head}
          onSelect={() => void stash(tab, repo)}
        >
          Put changes aside…
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        {workspaceOf(repo) ? (
          <DropdownMenuItem onSelect={() => openGraph(tab, repo)}>Commit graph</DropdownMenuItem>
        ) : null}
        {hub ? (
          <DropdownMenuItem onSelect={() => openPage(tab, hub.url)}>
            Open on GitHub
          </DropdownMenuItem>
        ) : null}
        <DropdownMenuItem onSelect={() => openTerminalAt(worktreeId, repo, tabId)}>
          Open terminal here
        </DropdownMenuItem>
        <DropdownMenuItem
          onSelect={() => {
            const groupId = beside()
            openFileBrowser(worktreeId, groupId, {
              path: repo,
              split: groupId ? { sourceGroupId: groupId, splitDirection: 'right' } : undefined
            })
          }}
        >
          Show files
        </DropdownMenuItem>
        <DropdownMenuItem
          onSelect={() =>
            // After the menu has closed, which would take the list of agents with it.
            setTimeout(() => sortOut(tab, repo, describe(details, summary?.unpushed ?? 0)), 50)
          }
        >
          Sort out with Claude…
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onSelect={() => {
            hideRepo(repo)
            closeRepo(tabId)
          }}
        >
          Hide this repo
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

export const describe = (details: OpenRepoProps['details'], unpushed: number): string =>
  [
    details.operation ? `a ${details.operation} is half done` : '',
    details.branch ? `the branch is ${details.branch}` : 'no branch is checked out',
    `${details.files.length} uncommitted files`,
    `${unpushed} commits not pushed`,
    `${details.behind} commits behind`
  ]
    .filter(Boolean)
    .join(', ')
