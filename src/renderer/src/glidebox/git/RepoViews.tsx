import { useState } from 'react'
import {
  ArrowDown,
  Check,
  ChevronDown,
  ChevronRight,
  CircleDashed,
  CircleX,
  Cloud,
  FolderGit2,
  GitBranch
} from 'lucide-react'
import type { CheckState } from '../../../../shared/glidebox/git-tab'
import { answerNeed } from './git-commands'
import { openPage, type GitTab } from './git-openers'
import { groupRows, type Row } from './git-rows'
import { openRepo, patchGitTab, useGit, useGitTabs } from './git-state'

export type ReposProps = { tab: GitTab; rows: Row[]; cursor: string | undefined; narrow: boolean }

/** What every row in every view does with the mouse. */
function rowProps(tab: GitTab, row: Row, cursor: string | undefined) {
  return {
    role: 'option',
    'aria-selected': row.id === cursor,
    'data-row': row.id,
    onClick: () => patchGitTab(tab.tabId, { cursor: row.id }),
    onDoubleClick: () =>
      row.local ? openRepo(tab.tabId, row.id) : row.hub && openPage(tab, row.hub.url)
  }
}

/** The button that fixes what the row says. */
function NeedButton({
  tab,
  row,
  main,
  className = 'gbg-do'
}: {
  tab: GitTab
  row: Row
  main?: boolean
  className?: string
}): React.JSX.Element | null {
  const busy = useGit((git) => git.busy[row.id])
  const { act } = row.state
  return act ? (
    <button
      type="button"
      tabIndex={-1}
      className={className}
      data-main={main ? '' : undefined}
      disabled={Boolean(busy)}
      onClick={(event) => {
        event.stopPropagation()
        answerNeed(tab, row, act.need)
      }}
      onDoubleClick={(event) => event.stopPropagation()}
    >
      {busy || act.label}
    </button>
  ) : null
}

export function Checks({ state }: { state: CheckState | undefined }): React.JSX.Element | null {
  return state === 'ok' ? (
    <Check className="gbg-good" aria-label="Checks passed" />
  ) : state === 'failed' ? (
    <CircleX className="gbg-bad" aria-label="Checks failed" />
  ) : state === 'running' ? (
    <CircleDashed className="gbg-warn" aria-label="Checks are running" />
  ) : null
}

// ---- Table

export function RepoTable({ tab, rows, cursor, narrow }: ReposProps): React.JSX.Element {
  return (
    <div className="gbf-scroll gbg-table scrollbar-sleek">
      {narrow ? null : (
        <div className="gbg-row gbg-head" aria-hidden>
          <span className="gbf-name">Repo</span>
          <span className="gbg-branch">Branch</span>
          <span className="gbg-number">Changes</span>
          <span className="gbg-sync">GitHub</span>
          <span className="gbg-number">PRs</span>
          <span className="gbg-number">Checks</span>
          <span className="gbg-number">Alerts</span>
        </div>
      )}
      {groupRows(rows).map(({ title, rows: own }) => (
        <section key={title} aria-label={title}>
          <h4>{title}</h4>
          {own.map((row) => {
            const { id, name, local, hub, state } = row
            return (
              <div key={id} className="gbg-row" {...rowProps(tab, row, cursor)}>
                {local ? <FolderGit2 aria-hidden /> : <Cloud aria-hidden />}
                <span className="gbf-name">{name}</span>
                {!local ? (
                  <NeedButton tab={tab} row={row} className="gbg-link" />
                ) : narrow ? (
                  <>
                    <span data-tone={state.tone}>{state.tone === 'quiet' ? '' : state.sync}</span>
                    <span className="gbg-number">{local.changes || ''}</span>
                  </>
                ) : (
                  <>
                    <span className="gbg-branch">
                      <GitBranch aria-hidden />
                      <i>{local.branch ?? 'No branch'}</i>
                    </span>
                    <span className="gbg-number" data-zero={local.changes === 0 ? '' : undefined}>
                      {local.changes}
                    </span>
                    <span className="gbg-sync" data-tone={state.tone}>
                      {state.sync}
                    </span>
                    <span className="gbg-number">{hub?.prs.length || ''}</span>
                    <span className="gbg-number">
                      <Checks state={hub?.checks} />
                    </span>
                    <span className="gbg-number">{hub?.alerts || ''}</span>
                  </>
                )}
              </div>
            )
          })}
        </section>
      ))}
    </div>
  )
}

// ---- Inbox

const NEEDS = [
  ['mac', 'Only on this Mac'],
  ['waiting', 'Waiting for you']
] as const

function Quiet({
  label,
  rows,
  open,
  ...props
}: Omit<ReposProps, 'narrow'> & { label: string; open: boolean }): React.JSX.Element | null {
  const [wanted, setWanted] = useState(false)
  const shown = open || wanted
  const Arrow = shown ? ChevronDown : ChevronRight
  return rows.length === 0 ? null : (
    <section>
      <button
        type="button"
        tabIndex={-1}
        className="gbg-quiet"
        aria-expanded={shown}
        onClick={() => setWanted(!wanted)}
      >
        {rows[0].local ? <Check className="gbg-good" aria-hidden /> : <Cloud aria-hidden />}
        <span>{label}</span>
        <Arrow aria-hidden />
      </button>
      {shown ? rows.map((row) => <Need key={row.id} row={row} {...props} />) : null}
    </section>
  )
}

function Need({
  tab,
  row,
  cursor
}: {
  tab: GitTab
  row: Row
  cursor: string | undefined
}): React.JSX.Element {
  return (
    <div className="gbg-need" {...rowProps(tab, row, cursor)}>
      <div>
        <b>{row.name}</b>
        <p>{row.state.say}</p>
      </div>
      <NeedButton tab={tab} row={row} main={row.id === cursor} />
    </div>
  )
}

const repos = (n: number): string => (n === 1 ? '1 repo is' : `${n} repos are`)

export function RepoInbox({ tab, rows, cursor }: ReposProps): React.JSX.Element {
  const searching = useGitTabs((tabs) => Boolean(tabs[tab.tabId]?.query))
  const of = (level: Row['state']['level']): Row[] =>
    rows.filter(({ state }) => state.level === level)
  const [fine, away] = [of('fine'), of('away')]
  const needing = rows.length - fine.length - away.length
  return (
    <div className="gbf-scroll gbg-inbox scrollbar-sleek">
      {needing === 0 && !searching ? (
        <div className="gbg-clear">
          <Check aria-hidden />
          <b>Nothing needs you</b>
          <p>Every repo is committed, pushed and up to date.</p>
        </div>
      ) : null}
      {NEEDS.map(([level, title]) => {
        const own = of(level)
        return own.length > 0 ? (
          <section key={level} aria-label={title}>
            <h3>{title}</h3>
            {own.map((row) => (
              <Need key={row.id} tab={tab} row={row} cursor={cursor} />
            ))}
          </section>
        ) : null
      })}
      <div className="gbg-rest">
        <Quiet
          tab={tab}
          rows={fine}
          cursor={cursor}
          label={`${repos(fine.length)} in order`}
          open={searching}
        />
        <Quiet
          tab={tab}
          rows={away}
          cursor={cursor}
          label={`${repos(away.length)} only on GitHub`}
          open={searching}
        />
      </div>
    </div>
  )
}

// ---- Tracks

/** One line from this Mac to GitHub. It breaks where work cannot get further by itself. */
export function RepoTracks({ tab, rows, cursor, narrow }: ReposProps): React.JSX.Element {
  return (
    <div className="gbf-scroll gbg-tracks scrollbar-sleek" data-small={narrow ? '' : undefined}>
      {narrow ? null : (
        <div className="gbg-track gbg-head" aria-hidden>
          <span>Repo</span>
          <span>Changed</span>
          <span>Committed</span>
          <span>On GitHub</span>
          <span>Pull requests</span>
        </div>
      )}
      {rows.map((row) => (
        <Track key={row.id} tab={tab} row={row} cursor={cursor} narrow={narrow} />
      ))}
    </div>
  )
}

function Track({
  tab,
  row,
  cursor,
  narrow
}: Omit<ReposProps, 'rows'> & { row: Row }): React.JSX.Element {
  const { name, local, hub, state } = row
  const { act } = state
  const prs = hub?.prs.length ?? 0
  const changes = local?.changes ?? 0
  const waiting =
    !local || local.error ? 0 : !local.remote ? (local.head ? 'All' : 0) : local.unpushed
  const behind = local?.behind ? String(local.behind) : state.sync.endsWith('moved') ? 'New' : ''
  // Nothing of this branch is on GitHub yet.
  const cut = Boolean(local && (!local.remote || (local.unpushed > 0 && !local.upstream)))
  return (
    <div className="gbg-track" {...rowProps(tab, row, cursor)} title={state.say}>
      <span className="gbg-who">
        <b>{name}</b>
        <small>
          {narrow ? state.say : (local?.branch ?? (local ? 'No branch' : 'Not on this Mac'))}
        </small>
      </span>
      <span className="gbg-cell" data-first data-none={local ? undefined : ''}>
        {local ? <Stop full={changes > 0}>{narrow ? null : changes || null}</Stop> : null}
      </span>
      <span
        className="gbg-cell"
        data-none={local ? undefined : ''}
        data-broken={cut ? '' : undefined}
      >
        {local ? <Stop full={Boolean(waiting)}>{narrow ? null : waiting || null}</Stop> : null}
      </span>
      <span
        className="gbg-cell"
        data-none={cut || !local ? '' : undefined}
        data-last={prs === 0 ? '' : undefined}
      >
        {cut || !local ? (
          narrow ? (
            <Stop missing />
          ) : act && ['publish', 'push', 'clone'].includes(act.need) ? (
            <NeedButton tab={tab} row={row} className="gbg-link" />
          ) : null
        ) : behind ? (
          <Stop incoming>
            {narrow ? null : (
              <>
                <ArrowDown aria-hidden />
                {behind}
              </>
            )}
          </Stop>
        ) : (
          <Stop good>{narrow ? null : <Check aria-label="Up to date" />}</Stop>
        )}
      </span>
      {narrow ? null : (
        <span className="gbg-cell" data-last data-none={prs > 0 ? undefined : ''}>
          {prs > 0 ? <Stop full>{prs} open</Stop> : null}
        </span>
      )}
    </div>
  )
}

function Stop({
  full,
  incoming,
  good,
  missing,
  children
}: {
  full?: boolean
  incoming?: boolean
  good?: boolean
  missing?: boolean
  children?: React.ReactNode
}): React.JSX.Element {
  const kind = missing ? 'missing' : incoming ? 'in' : good ? 'good' : full ? 'full' : 'idle'
  return (
    <i className="gbg-stop" data-kind={kind}>
      {children}
    </i>
  )
}
