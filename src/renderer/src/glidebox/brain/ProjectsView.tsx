import { ArrowLeft } from 'lucide-react'
import type { BrainStats } from '../../../../shared/glidebox/brain/brain-types'
import { useItems, useOverview, useStats, useTab, writeNote } from './brain-actions'
import { brain, patchBrainTab, useAsk } from './brain-state'
import { agentName, Answer, Empty, plural, Tool, useProjectName } from './BrainParts'
import { DayBars, dayName, lastDays, Spark } from './charts'
import { EntryRow } from './EntryPage'
import { ToolServers } from './ToolServers'

const DAYS = 30
const GLOBAL = 'global'

export function ProjectsView(): React.JSX.Element {
  const { project } = useTab().state
  return project ? <Project key={project} id={project} /> : <Projects />
}

const rowsOf = (stats: BrainStats | undefined, id: string): BrainStats['days'] =>
  stats?.days.filter(({ project }) => project === id) ?? []

function Projects(): React.JSX.Element {
  const { tabId, cwd } = useTab()
  const overview = useOverview()
  const stats = useStats().value
  const items = useItems().value
  const everywhere = items?.filter(({ ref }) => ref.startsWith('note:global/')).length ?? 0
  return (
    <Answer asked={overview}>
      {({ projects }) => {
        const known = new Map(projects.map((project) => [project.id, project]))
        // A project agents only searched in has no notes yet, but it is one too.
        const silent = [...new Set(stats?.days.map(({ project }) => project))]
          .filter((id) => !known.has(id))
          .map((id) => ({ id, name: '', root: '', notes: 0 }))
        const all = [...projects, ...silent]
          .map((project) => {
            const rows = rowsOf(stats, project.id)
            return {
              ...project,
              days: lastDays(rows, DAYS),
              last: rows.reduce((last, { day }) => (day > last ? day : last), ''),
              agents: [...new Set(rows.map(({ agent }) => agentName(agent)))]
            }
          })
          .toSorted(
            (a, b) =>
              Number(b.root === cwd) - Number(a.root === cwd) ||
              b.last.localeCompare(a.last) ||
              b.notes - a.notes
          )
        return (
          <div
            className="gbf-scroll scrollbar-sleek gbb-rows gbb-projects"
            role="listbox"
            tabIndex={0}
            aria-label="Projects"
          >
            <div className="gbb-row gbb-heads" aria-hidden>
              <small className="gbb-names">Project</small>
              <small className="gbb-wide-only">Used by, last</small>
              <small className="gbb-spark">{DAYS} days</small>
              <small className="gbb-end">In the Brain</small>
            </div>
            <button
              type="button"
              role="option"
              tabIndex={-1}
              aria-selected={false}
              className="gbb-row"
              onClick={() => patchBrainTab(tabId, { project: GLOBAL })}
            >
              <span className="gbb-names">
                <span>Every project</span>
                <small>Notes that agents can read everywhere</small>
              </span>
              <small className="gbb-end">{plural(everywhere, 'note')}</small>
            </button>
            {all.map(({ id, root, notes, days, last, agents }) => (
              <ProjectRow
                key={id}
                id={id}
                root={root}
                notes={notes}
                spark={
                  <Spark
                    days={days}
                    label={`${plural(
                      days.reduce((sum, { total }) => sum + total, 0),
                      'use'
                    )} in ${DAYS} days`}
                  />
                }
                last={last ? `${agents.join(', ')} · ${dayName(last, 'short')}` : 'Not used yet'}
                here={root === cwd}
              />
            ))}
          </div>
        )
      }}
    </Answer>
  )
}

function ProjectRow({
  id,
  root,
  notes,
  spark,
  last,
  here
}: {
  id: string
  root: string
  notes: number
  spark: React.ReactNode
  last: string
  here: boolean
}): React.JSX.Element {
  const { tabId } = useTab()
  const projectName = useProjectName()
  return (
    <button
      type="button"
      role="option"
      tabIndex={-1}
      aria-selected={false}
      className="gbb-row"
      onClick={() => patchBrainTab(tabId, { project: id })}
    >
      <span className="gbb-names">
        <span dir="auto">
          {projectName(id)} {here ? <small>this one</small> : null}
        </span>
        <small title={root}>{root || 'No notes yet, so its folder is not on record'}</small>
      </span>
      <small className="gbb-wide-only">{last}</small>
      {spark}
      <small className="gbb-end">{plural(notes, 'note')}</small>
    </button>
  )
}

function Project({ id }: { id: string }): React.JSX.Element {
  const tab = useTab()
  const { cwd, live, tabId } = tab
  const projectName = useProjectName()
  const overview = useOverview().value
  const stats = useStats().value
  const root = id === GLOBAL ? cwd : overview?.projects.find((project) => project.id === id)?.root
  const items = useAsk(root ? `items ${root}` : null, () => brain().items(root ?? cwd), live)
  const days = lastDays(rowsOf(stats, id), DAYS)
  const total = days.reduce((sum, day) => sum + day.total, 0)
  return (
    <div className="gbb-list">
      <div className="gbb-subbar">
        <Tool
          label="All projects (Esc)"
          onClick={() => patchBrainTab(tabId, { project: null, chosen: null })}
        >
          <ArrowLeft />
        </Tool>
        <span className="gbb-title" dir="auto">
          {projectName(id)}
        </span>
        <span className="gbg-space" />
        {root ? (
          <button
            type="button"
            className="gbb-do"
            onClick={() => void writeNote(tab, id === GLOBAL ? { everywhere: true } : { root })}
          >
            New note
          </button>
        ) : null}
      </div>
      {id === GLOBAL ? null : (
        <section className="gbb-pad">
          <DayBars
            days={days}
            rest={`Used ${plural(total, 'time')} by agents in the last ${DAYS} days`}
          />
          {root ? <ToolServers root={root} /> : null}
        </section>
      )}
      {!root ? (
        <Empty title="No notes yet" />
      ) : (
        <Answer asked={items}>
          {(all) => {
            const own = all.filter(({ ref }) => ref.startsWith(`note:${id}/`))
            return own.length === 0 ? (
              <Empty title="No notes yet" />
            ) : (
              <div
                className="gbf-scroll scrollbar-sleek gbb-rows"
                role="listbox"
                tabIndex={0}
                aria-label="Notes"
              >
                {own.map((item) => (
                  <EntryRow key={item.ref} item={item} tab={tab} />
                ))}
              </div>
            )
          }}
        </Answer>
      )}
    </div>
  )
}
