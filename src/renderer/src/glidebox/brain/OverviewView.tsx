import type { BrainStats } from '../../../../shared/glidebox/brain/brain-types'
import { choose, useItems, useOverview, useStats, useTab, writeNote } from './brain-actions'
import { brain, patchBrainTab, showView, useAsk } from './brain-state'
import {
  agentName,
  Answer,
  count,
  KIND_ICONS,
  KIND_NAMES,
  KindIcon,
  kindOf,
  kindsIn,
  plural,
  useTitles
} from './BrainParts'
import { DayBars, lastDays, RankBars } from './charts'
import { ChangeRow } from './ActivityView'
import { ToolServers } from './ToolServers'

const DAYS = 30
const TOP = 6

export function OverviewView(): React.JSX.Element {
  const tab = useTab()
  const overview = useOverview()
  return (
    <div className="gbf-scroll scrollbar-sleek gbb-overview">
      <Answer asked={overview}>
        {({ items, review }) => (
          <>
            {review > 0 ? (
              <p className="gbb-notice">
                {plural(review, 'note')} {review === 1 ? 'waits' : 'wait'} for your decision.{' '}
                <button
                  type="button"
                  className="gbb-link"
                  onClick={() => showView(tab.tabId, 'review')}
                >
                  Review
                </button>
              </p>
            ) : null}
            {items.note === 0 ? (
              <p className="gbb-notice">
                No notes yet. Agents save what they learn here, and you can write one yourself.{' '}
                <button type="button" className="gbb-link" onClick={() => void writeNote(tab)}>
                  New note
                </button>
              </p>
            ) : null}
            <ToolServers root={tab.cwd} quiet />
            <ul className="gbb-tiles">
              {kindsIn(items).map((kind) => {
                const Icon = KIND_ICONS[kind]
                return (
                  <li key={kind}>
                    <button
                      type="button"
                      onClick={() => {
                        patchBrainTab(tab.tabId, { kind })
                        showView(tab.tabId, 'library')
                      }}
                    >
                      <span>
                        <Icon className="gbb-kind" data-kind={kind} aria-hidden />
                        {KIND_NAMES[kind]}
                      </span>
                      <b>{count(items[kind])}</b>
                    </button>
                  </li>
                )
              })}
            </ul>
          </>
        )}
      </Answer>
      <Answer asked={useStats()}>{(stats) => <Use stats={stats} />}</Answer>
    </div>
  )
}

function Use({ stats }: { stats: BrainStats }): React.JSX.Element {
  const tab = useTab()
  const title = useTitles()
  const items = useItems().value
  const days = lastDays(stats.days, DAYS)
  const since = days[0].day
  const total = days.reduce((sum, day) => sum + day.total, 0)
  const agents = new Map<string, number>()
  for (const { day, agent, count: uses } of stats.days) {
    if (day >= since) {
      agents.set(agent, (agents.get(agent) ?? 0) + uses)
    }
  }
  const opened = stats.entries
    .filter((entry) => entry.opened > 0)
    .toSorted((a, b) => b.opened - a.opened)
    .slice(0, TOP)
  const used = new Set(stats.entries.map(({ ref }) => ref))
  const unused = (items ?? []).filter(({ kind, ref }) => kind === 'note' && !used.has(ref))
  return (
    <>
      <section className="gbb-card" data-wide="">
        <h3>Use by agents</h3>
        {total === 0 ? (
          <p className="gbb-quiet">No agent used the Brain in the last {DAYS} days.</p>
        ) : (
          <DayBars
            days={days}
            rest={`${plural(total, 'time')} in the last ${DAYS} days, in all projects`}
            onPick={() => showView(tab.tabId, 'timeline')}
          />
        )}
      </section>
      <section className="gbb-card">
        <h3>Opened most in this project</h3>
        {opened.length === 0 ? (
          <p className="gbb-quiet">Nothing was opened yet.</p>
        ) : (
          <RankBars
            rows={opened.map(({ ref, opened: times, shown }) => ({
              key: ref,
              name: (
                <>
                  <KindIcon kind={kindOf(ref)} />
                  <span dir="auto">{title(ref)}</span>
                </>
              ),
              value: times,
              title: `Opened ${plural(times, 'time')}, shown ${plural(shown, 'time')}`,
              onPick: () => void choose(tab, ref)
            }))}
          />
        )}
      </section>
      <Latest />
      <section className="gbb-card">
        <h3>Agents, last {DAYS} days</h3>
        {agents.size === 0 ? (
          <p className="gbb-quiet">No agent yet.</p>
        ) : (
          <RankBars
            rows={[...agents]
              .toSorted(([, a], [, b]) => b - a)
              .slice(0, TOP)
              .map(([agent, value]) => ({ key: agent, name: agentName(agent), value }))}
          />
        )}
      </section>
      {unused.length > 0 ? (
        <section className="gbb-card">
          <h3>Notes no agent here has used</h3>
          <p className="gbb-links">
            {unused.slice(0, 6).map(({ ref, title: name }) => (
              <button
                key={ref}
                type="button"
                className="gbb-link"
                dir="auto"
                onClick={() => void choose(tab, ref)}
              >
                {name}
              </button>
            ))}
            {unused.length > 6 ? <span>and {count(unused.length - 6)} more</span> : null}
          </p>
        </section>
      ) : null}
    </>
  )
}

function Latest(): React.JSX.Element | null {
  const { tabId, live } = useTab()
  const changes = useAsk('history', () => brain().history(), live).value ?? []
  return changes.length === 0 ? null : (
    <section className="gbb-card">
      <h3>Latest changes</h3>
      <div className="gbb-rows">
        {changes.slice(0, 6).map((change) => (
          <ChangeRow
            key={change.id}
            change={change}
            onOpen={() => {
              showView(tabId, 'activity')
              patchBrainTab(tabId, { activity: 'changes', change: change.id })
            }}
          />
        ))}
      </div>
    </section>
  )
}
