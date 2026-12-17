import { useState } from 'react'
import { isImeOwnedKeyboardEvent } from '@/lib/text-input/ime/ime-composition-keyboard-event'
import {
  Archive,
  ArrowUp,
  Check,
  Folders,
  GitBranch,
  GitCommitHorizontal,
  GitPullRequest,
  Tag,
  Trash2
} from 'lucide-react'
import { toast } from 'sonner'
import { fileName, parentFolder } from '../../../../shared/glidebox/file-browser'
import { dayLabel } from '../../../../shared/glidebox/git-needs'
import type { GitCommit } from '../../../../shared/glidebox/git-tab'
import { act, commit, deleteBranch, discard, dropStash, setDraft } from './git-commands'
import { openPage, workspaceOf } from './git-openers'
import { patchGitTab, useGit, useGitTabs } from './git-state'
import { commitKey, fileSides, pathsOf, type FileSide, type OpenRepoProps } from './open-repo'
import { Checks } from './RepoViews'

const MAX_ROWS = 400

export const toggleStaged = (repo: string, sides: readonly FileSide[], staged: boolean): void => {
  if (sides.length > 0) {
    void act(repo, { do: staged ? 'unstage' : 'stage', paths: pathsOf(sides) })
  }
}

export function LineCounts({ file }: { file: FileSide['file'] }): React.JSX.Element {
  return (
    <span className="gbg-counts">
      {file.added > 0 ? <i data-kind="add">+{file.added}</i> : null}
      {file.removed > 0 ? <i data-kind="del">-{file.removed}</i> : null}
    </span>
  )
}

export function FileRows({
  tab,
  repo,
  sides,
  chosen,
  below
}: Pick<OpenRepoProps, 'tab' | 'repo'> & {
  sides: readonly FileSide[]
  chosen: string | undefined
  /** Drawn right under the chosen file. */
  below?: React.ReactNode
}): React.JSX.Element {
  return (
    <>
      {sides.slice(0, MAX_ROWS).map((side) => {
        const { key, file, staged } = side
        const folder = parentFolder(`/${file.path}`).slice(1)
        const letter = staged ? file.staged : file.unstaged
        return (
          <div key={key}>
            <div
              className="gbg-row gbg-file"
              role="option"
              aria-selected={key === chosen}
              data-row={key}
              title={file.path}
              onClick={() => patchGitTab(tab.tabId, { cursor: key })}
            >
              <button
                type="button"
                role="checkbox"
                tabIndex={-1}
                aria-checked={staged}
                aria-label={`Commit ${file.path}`}
                className="gbg-box"
                onClick={(event) => {
                  event.stopPropagation()
                  toggleStaged(repo, [side], staged)
                }}
              >
                {staged ? <Check /> : null}
              </button>
              <span className="gbf-name">
                {fileName(file.path)}
                {folder ? <small>{folder}</small> : null}
              </span>
              {staged ? null : (
                <button
                  type="button"
                  tabIndex={-1}
                  className="gbg-quick"
                  title="Discard (d)"
                  aria-label={`Discard ${file.path}`}
                  onClick={(event) => {
                    event.stopPropagation()
                    void discard(tab, repo, [file.path])
                  }}
                >
                  <Trash2 />
                </button>
              )}
              <LineCounts file={file} />
              <b className="gbg-letter" data-letter={letter}>
                {letter}
              </b>
            </div>
            {key === chosen ? below : null}
          </div>
        )
      })}
      {sides.length > MAX_ROWS ? (
        <p className="gbf-note">And {sides.length - MAX_ROWS} more files.</p>
      ) : null}
    </>
  )
}

export function CommitBox({ repo, details }: OpenRepoProps): React.JSX.Element {
  const message = useGit((git) => git.drafts[repo] ?? '')
  const busy = useGit((git) => git.busy[repo])
  const [amend, setAmend] = useState(false)
  const [writing, setWriting] = useState(false)
  const { staged, open } = fileSides(details.files)
  const [last] = details.commits
  const conflict = details.files.some(({ unstaged }) => unstaged === 'U')
  const amending = amend && last?.local === true
  // With nothing checked it offers all of it, and says so.
  const all = staged.length === 0 && !amending ? open : []
  const n = staged.length + all.length
  const run = (): void => {
    if (message.trim() && !busy && !conflict && (n > 0 || amending)) {
      void commit(repo, amending, pathsOf(all)).then((done) => done && setAmend(false))
    }
  }
  const write = async (): Promise<void> => {
    setWriting(true)
    try {
      const answer = await window.api.git.generateCommitMessage({ worktreePath: repo })
      if (answer.success) {
        setDraft(repo, answer.message)
      } else if (answer.error) {
        toast.error(answer.error)
      }
    } catch {
      toast.error('No message could be written.')
    } finally {
      setWriting(false)
    }
  }
  return (
    <div className="gbg-commit">
      <textarea
        aria-label="Commit message"
        placeholder={conflict ? 'Resolve the conflicts first' : 'What did you change?'}
        value={message}
        rows={2}
        onChange={(event) => setDraft(repo, event.target.value)}
        onKeyDown={(event) => {
          if (
            event.key === 'Enter' &&
            (event.metaKey || event.ctrlKey) &&
            !isImeOwnedKeyboardEvent(event)
          ) {
            event.preventDefault()
            run()
          }
        }}
      />
      <div>
        {workspaceOf(repo) ? (
          <button
            type="button"
            className="gbg-ghost"
            disabled={writing || staged.length === 0}
            title={staged.length === 0 ? 'Check the files to commit first' : undefined}
            onClick={() => void write()}
          >
            {writing ? 'Writing…' : 'Write it for me'}
          </button>
        ) : null}
        {last ? (
          <button
            type="button"
            role="switch"
            aria-checked={amending}
            className="gbg-ghost"
            disabled={!last.local}
            title={
              last.local
                ? `Add to "${last.title}" instead of making a new commit`
                : 'The last commit is already on GitHub'
            }
            onClick={() => {
              setAmend(!amending)
              if (!amending && !message) {
                setDraft(repo, last.title)
              }
            }}
          >
            Amend last
          </button>
        ) : null}
        <span className="gbg-space" />
        <button
          type="button"
          className="gbg-do"
          data-main
          disabled={Boolean(busy) || conflict || !message.trim() || (n === 0 && !amending)}
          onClick={run}
        >
          {busy === 'Committing'
            ? busy
            : amending
              ? 'Amend'
              : all.length > 0
                ? `Commit all ${n}`
                : `Commit ${n} ${n === 1 ? 'file' : 'files'}`}
        </button>
      </div>
    </div>
  )
}

const clock = (date: number): string => {
  const day = dayLabel(date)
  return day === 'today'
    ? new Date(date).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
    : day
}

export function CommitRows({
  tab,
  commits,
  cursor
}: Pick<OpenRepoProps, 'tab' | 'cursor'> & { commits: readonly GitCommit[] }): React.JSX.Element {
  return (
    <>
      {commits.map((one) => (
        <div
          key={one.oid}
          className="gbg-row"
          role="option"
          aria-selected={commitKey(one) === cursor}
          data-row={commitKey(one)}
          title={`${one.title}\n${one.author}`}
          onClick={() =>
            patchGitTab(tab.tabId, {
              cursor:
                useGitTabs.getState()[tab.tabId]?.cursor === commitKey(one) ? null : commitKey(one)
            })
          }
        >
          {one.local ? (
            <ArrowUp className="gbg-warn" aria-label="Not pushed" />
          ) : (
            <GitCommitHorizontal aria-hidden />
          )}
          <span className="gbf-name">{one.title}</span>
          <small>{clock(one.date)}</small>
        </div>
      ))}
    </>
  )
}

export function BranchRows({ tab, repo, details, summary }: OpenRepoProps): React.JSX.Element {
  return (
    <>
      {details.branches.map(({ name, current, ahead, behind, gone, date }) => {
        const alone = summary?.onlyHere.includes(name) || (current && summary?.unpushed)
        const state = [
          current ? 'current' : '',
          summary?.remote && alone ? 'not all on GitHub' : '',
          gone ? 'deleted on GitHub' : '',
          !alone && ahead > 0 ? `${ahead} ahead` : '',
          behind > 0 ? `${behind} behind` : ''
        ].filter(Boolean)
        return (
          <div key={name} className="gbg-row" title={name}>
            <GitBranch aria-hidden />
            <span className="gbf-name">{name}</span>
            <span className="gbg-more">
              {current ? null : (
                <>
                  <button
                    type="button"
                    onClick={() => void act(repo, { do: 'switch', branch: name })}
                  >
                    Switch
                  </button>
                  <button type="button" onClick={() => void deleteBranch(tab, repo, name)}>
                    Delete
                  </button>
                </>
              )}
              {alone && summary?.remote ? (
                <button
                  type="button"
                  onClick={() => void act(repo, { do: 'pushBranch', branch: name })}
                >
                  Push
                </button>
              ) : null}
            </span>
            <small data-tone={alone ? 'warn' : undefined}>
              {state.join(', ') || dayLabel(date)}
            </small>
          </div>
        )
      })}
    </>
  )
}

export function PrRows({ tab, hub }: OpenRepoProps): React.JSX.Element {
  return (
    <>
      {hub?.prs.map((pr) => (
        <button
          key={pr.number}
          type="button"
          className="gbg-row"
          title={`${pr.title}\nby ${pr.author}`}
          onClick={() => openPage(tab, pr.url)}
        >
          <GitPullRequest aria-hidden />
          <span className="gbf-name">
            {pr.title}
            <small>{pr.draft ? `draft by ${pr.author}` : pr.author}</small>
          </span>
          {pr.wantsMe ? <small data-tone="warn">your review</small> : null}
          <Checks state={pr.checks} />
        </button>
      ))}
    </>
  )
}

export function StashRows({ tab, repo, details }: OpenRepoProps): React.JSX.Element {
  return (
    <>
      {details.stashes.map(({ oid, title, date }) => (
        <div key={oid} className="gbg-row" title={title}>
          <Archive aria-hidden />
          <span className="gbf-name">{title.replace(/^(WIP )?[Oo]n [^:]+: /, '')}</span>
          <span className="gbg-more">
            <button type="button" onClick={() => void act(repo, { do: 'applyStash', oid })}>
              Take back
            </button>
            <button type="button" onClick={() => void dropStash(tab, repo, oid)}>
              Delete
            </button>
          </span>
          <small>{dayLabel(date)}</small>
        </div>
      ))}
    </>
  )
}

export function TagRows({ details }: OpenRepoProps): React.JSX.Element {
  return (
    <>
      {details.tags.map(({ name, date }) => (
        <div key={name} className="gbg-row">
          <Tag aria-hidden />
          <span className="gbf-name">{name}</span>
          <small>{dayLabel(date)}</small>
        </div>
      ))}
    </>
  )
}

export function WorktreeRows({ details }: OpenRepoProps): React.JSX.Element {
  return (
    <>
      {details.worktrees.map(({ path, branch }) => (
        <div key={path} className="gbg-row" title={path}>
          <Folders aria-hidden />
          <span className="gbf-name">
            {fileName(path)}
            <small>{path}</small>
          </span>
          <small>{branch ?? 'no branch'}</small>
        </div>
      ))}
    </>
  )
}
