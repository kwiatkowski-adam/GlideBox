import { useMemo, useState } from 'react'
import { VirtualizedList } from '@/components/ui/virtualized-list'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import type { BrainChange, BrainUse } from '../../../../shared/glidebox/brain/brain-types'
import { keyOfUse, useStats, useTab } from './brain-actions'
import { brain, patchBrainTab, showSession, showView, useAsk } from './brain-state'
import {
  agentName,
  Answer,
  Choices,
  Empty,
  useProjectName,
  useTitles,
  VERBS,
  When
} from './BrainParts'
import { dayName, dayStart, Heatmap, today } from './charts'
import { ChangeRow } from './ActivityView'
import { Lanes } from './Lanes'

export type Event =
  | { key: string; at: number; agent: string; project: string; use: BrainUse }
  | { key: string; at: number; agent: string; project: string; change: BrainChange }

const ALL = 'all'
const DAY = 86_400_000

function eventsOf(uses: readonly BrainUse[], changes: readonly BrainChange[]): Event[] {
  return [
    ...uses.map((use): Event => ({
      key: keyOfUse(use),
      at: Date.parse(use.at),
      agent: use.agent,
      project: use.project,
      use
    })),
    ...changes
      // What an agent saves is on record as a use already.
      .filter(({ action, by }) => action !== 'save' || by === 'you')
      .map((change): Event => ({
        key: change.id,
        at: Date.parse(change.at),
        agent: change.by,
        project: change.files[0]?.note.split('/')[0] ?? 'global',
        change
      }))
  ].toSorted((a, b) => b.at - a.at)
}

/** Everything that happened, by day and by hour. */
export function TimelineView(): React.JSX.Element {
  const { live } = useTab()
  const stats = useStats()
  const uses = useAsk('uses', () => brain().uses(), live)
  const changes = useAsk('history', () => brain().history(), live).value
  const projectName = useProjectName()
  const [day, setDay] = useState<string | null>(null)
  const [agent, setAgent] = useState(ALL)
  const [project, setProject] = useState(ALL)
  const [slot, setSlot] = useState<ReadonlySet<string> | null>(null)
  const [lanes, setLanes] = useState<'agent' | 'project'>('agent')
  const events = useMemo(() => eventsOf(uses.value ?? [], changes ?? []), [uses.value, changes])
  const rows = stats.value?.days ?? []
  const names = (of: (event: Event) => string, more: string[]): string[] =>
    [...new Set([...events.map(of), ...more])].sort()
  const matches = (row: { agent: string; project: string }): boolean =>
    (agent === ALL || row.agent === agent) && (project === ALL || row.project === project)
  const from = day ? dayStart(day).getTime() : dayStart(today()).getTime() - 6 * DAY
  const start = dayStart(day ?? today())
  // Not 24 hours on the days when the clocks change.
  const to = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 1).getTime()
  const shown = events.filter((event) => event.at >= from && event.at < to && matches(event))
  const laneOf = (event: Event): string =>
    lanes === 'agent' ? agentName(event.agent) : projectName(event.project)
  const listed = slot ? shown.filter(({ key }) => slot.has(key)) : shown
  const oldest = uses.value && uses.value.length >= 500 ? Date.parse(uses.value.at(-1)!.at) : 0
  const [scroller, setScroller] = useState<HTMLDivElement | null>(null)
  return (
    <div
      className="gbb-list"
      onKeyDown={(event) => {
        if (event.key === 'Escape' && (slot || day)) {
          event.preventDefault()
          event.stopPropagation()
          setSlot(null)
          if (!slot) {
            setDay(null)
          }
        }
      }}
    >
      <div className="gbb-subbar">
        <Pick
          label="Agent"
          all="All agents"
          value={agent}
          onChange={setAgent}
          options={names(
            (event) => event.agent,
            rows.map((row) => row.agent)
          ).map((id) => [id, agentName(id)])}
        />
        <Pick
          label="Project"
          all="All projects"
          value={project}
          onChange={setProject}
          options={names(
            (event) => event.project,
            rows.map((row) => row.project)
          ).map((id) => [id, projectName(id)])}
        />
        <Choices
          label="Lanes"
          options={[
            ['agent', 'By agent'],
            ['project', 'By project']
          ]}
          value={lanes}
          onChange={(by) => {
            setSlot(null)
            setLanes(by)
          }}
        />
      </div>
      <Answer asked={uses}>
        {() => (
          <div
            ref={setScroller}
            className="gbf-scroll scrollbar-sleek"
            tabIndex={0}
            role="group"
            aria-label="Timeline"
          >
            <div className="gbb-times">
              <Heatmap
                rows={rows.filter(matches)}
                chosen={day}
                onPick={(picked) => {
                  setSlot(null)
                  setDay(picked === day ? null : picked)
                }}
              />
              <div className="gbb-times-head">
                <h3>{day ? dayName(day) : 'Last 7 days'}</h3>
                {day ? (
                  <button
                    type="button"
                    className="gbb-link"
                    onClick={() => {
                      setSlot(null)
                      setDay(null)
                    }}
                  >
                    Last 7 days
                  </button>
                ) : null}
              </div>
              {shown.length > 0 ? (
                <Lanes
                  events={shown}
                  from={from}
                  to={to}
                  laneOf={laneOf}
                  whole={day === null}
                  slot={slot}
                  onPick={setSlot}
                />
              ) : null}
            </div>
            {oldest > from ? (
              <p className="gbb-quiet gbb-pad">
                Only the newest 500 uses are listed one by one. The squares count all of them.
              </p>
            ) : null}
            {shown.length === 0 ? (
              <Empty title={day ? 'Nothing on record for this day.' : 'Nothing in these days.'} />
            ) : (
              <EventList events={listed.length > 0 ? listed : shown} scroller={scroller} />
            )}
          </div>
        )}
      </Answer>
    </div>
  )
}

function Pick({
  label,
  all,
  value,
  options,
  onChange
}: {
  label: string
  all: string
  value: string
  options: [string, string][]
  onChange: (value: string) => void
}): React.JSX.Element {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger size="sm" aria-label={label}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={ALL}>{all}</SelectItem>
        {options.map(([id, name]) => (
          <SelectItem key={id} value={id}>
            {name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

export function useDescribe(): (event: Event) => string {
  const title = useTitles()
  return (event) => {
    if ('change' in event) {
      return `${agentName(event.agent)} changed ${title(`note:${event.change.files[0]?.note ?? ''}`)}`
    }
    const { action, query, refs } = event.use
    const what = query ? `“${query}”` : refs.map(title).slice(0, 3).join(', ')
    return `${agentName(event.agent)}: ${VERBS[action].toLowerCase()} ${what}`
  }
}

function EventList({
  events,
  scroller
}: {
  events: Event[]
  scroller: HTMLDivElement | null
}): React.JSX.Element {
  const { tabId } = useTab()
  const describe = useDescribe()
  const projectName = useProjectName()
  return (
    <div className="gbb-rows" role="listbox" aria-label="What happened">
      <VirtualizedList
        rows={events}
        getRowKey={(event) => event.key}
        scrollElement={scroller}
        estimateRowHeightPx={46}
        renderRow={(event) =>
          'change' in event ? (
            <ChangeRow
              key={event.key}
              change={event.change}
              onOpen={() => {
                showView(tabId, 'activity')
                patchBrainTab(tabId, { activity: 'changes', change: event.change.id })
              }}
            />
          ) : (
            <button
              key={event.key}
              type="button"
              role="option"
              tabIndex={-1}
              aria-selected={false}
              className="gbb-row"
              disabled={!event.use.session}
              onClick={() => showSession(tabId, event.use.session)}
            >
              <span className="gbb-names">
                <span dir="auto">{describe(event)}</span>
                <small>{projectName(event.project)}</small>
              </span>
              <small>
                <When at={event.use.at} />
              </small>
            </button>
          )
        }
      />
    </div>
  )
}
