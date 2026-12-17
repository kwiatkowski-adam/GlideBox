import { CircleX, FolderGit2, GitCommitHorizontal, GitPullRequest, ShieldAlert } from 'lucide-react'
import {
  capital,
  dayLabel,
  type AwayEvent,
  type GitNeed
} from '../../../../shared/glidebox/git-needs'
import { answerNeed } from './git-commands'
import { hideRepo, openPage, sortOut, type GitTab } from './git-openers'
import type { Row } from './git-rows'
import { markSeen, openRepo, useGit } from './git-state'

/** What a need means, for someone who does not live in git. */
const WHY: Partial<Record<GitNeed, string>> = {
  publish: 'There is no GitHub repo for it yet. If this disk fails, the work is gone.',
  push: 'Until you push, this work is only on this Mac.',
  pull: 'Someone, or you on another computer, added commits. Pulling brings them here.',
  fetch: 'GitHub has commits that this Mac has not seen.',
  review: 'Uncommitted changes are in no backup.',
  alerts: 'GitHub knows of security problems in packages this repo uses.',
  clone: 'Clone it to work on it here.'
}

const EVENT_ICONS = {
  commit: GitCommitHorizontal,
  pr: GitPullRequest,
  failed: CircleX,
  alert: ShieldAlert
}

/** The highlighted repo in words, with everything that can be done about it. */
export function RepoPane({ tab, row }: { tab: GitTab; row: Row }): React.JSX.Element {
  const { id, name, local, hub, state } = row
  const busy = useGit((git) => git.busy[id])
  const { act } = state
  const facts = [
    { label: 'Branch', value: local?.branch },
    { label: 'Last commit', value: local?.lastCommit && capital(dayLabel(local.lastCommit)) },
    { label: 'On GitHub', value: hub?.slug },
    { label: 'Folder', value: local?.path }
  ]
  return (
    <section className="gbg-pane" aria-label={`About ${name}`}>
      <header>
        <FolderGit2 aria-hidden />
        <b>{name}</b>
      </header>
      <div className="gbg-pane-body scrollbar-sleek">
        <p className="gbg-big">{state.say}.</p>
        {act && WHY[act.need] ? <p>{WHY[act.need]}</p> : null}
        <dl>
          {facts.map(({ label, value }) =>
            value ? (
              <div key={label}>
                <dt>{label}</dt>
                <dd title={value}>{value}</dd>
              </div>
            ) : null
          )}
        </dl>
        <div className="gbg-acts">
          {act && act.need !== 'open' && act.need !== 'review' ? (
            <button
              type="button"
              className="gbg-do"
              data-main
              disabled={Boolean(busy)}
              onClick={() => answerNeed(tab, row, act.need)}
            >
              {busy || act.label}
            </button>
          ) : null}
          {local ? (
            <button type="button" className="gbg-do" onClick={() => openRepo(tab.tabId, id)}>
              {local.changes > 0 ? 'Review changes' : 'Open'}
              <kbd>↵</kbd>
            </button>
          ) : null}
          {hub ? (
            <button type="button" className="gbg-do" onClick={() => openPage(tab, hub.url)}>
              Open on GitHub
            </button>
          ) : null}
          {local && act ? (
            <button type="button" className="gbg-do" onClick={() => sortOut(tab, id, state.say)}>
              Sort out with Claude
            </button>
          ) : null}
          <button type="button" className="gbg-ghost" onClick={() => hideRepo(id)}>
            Hide this repo
          </button>
        </div>
      </div>
    </section>
  )
}

/** What others did on GitHub. `full` fills the tab, otherwise it is a column beside the repos. */
export function AwayPane({
  tab,
  events,
  full
}: {
  tab: GitTab
  events: readonly AwayEvent[]
  full?: boolean
}): React.JSX.Element {
  const hub = useGit((git) => git.hub)
  const error = useGit((git) => git.hubError)
  return (
    <section
      className="gbg-pane"
      data-full={full ? '' : undefined}
      aria-label="Since you were away"
    >
      {full ? null : (
        <header>
          <b>Since you were away</b>
        </header>
      )}
      <div className="gbg-pane-body scrollbar-sleek">
        {error ? <p>{error}</p> : null}
        {events.length === 0 && !error ? (
          <p>{hub ? 'Nothing new on GitHub.' : 'Asking GitHub…'}</p>
        ) : null}
        {events.map(({ id, kind, text, repo, date, url }) => {
          const Icon = EVENT_ICONS[kind]
          return (
            <button
              key={id}
              type="button"
              className="gbg-event"
              data-kind={kind}
              onClick={() => openPage(tab, url)}
            >
              <Icon aria-hidden />
              <span>
                {text}
                <small>
                  {repo}, {dayLabel(date)}
                </small>
              </span>
            </button>
          )
        })}
        {events.length > 0 ? (
          <div className="gbg-acts">
            <button type="button" className="gbg-do" onClick={markSeen}>
              Mark all as seen
            </button>
          </div>
        ) : null}
      </div>
    </section>
  )
}
