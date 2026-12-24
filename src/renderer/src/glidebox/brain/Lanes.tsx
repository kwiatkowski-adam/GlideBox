import { useState } from 'react'
import { useIntlLocale } from '@/i18n/use-translate'
import { summary } from './ActivityView'
import { useTab } from './brain-actions'
import { agentName, count, fullDate, plural, rove } from './BrainParts'
import { useDescribe, type Event } from './TimelineView'

/** How many numbers fit beside each other. */
const ROOM = 42
const NARROW_ROOM = 9

/** What happened in one session is one group; groups too close to tell apart are one number. */
function groupsOf(events: readonly Event[], room: number): Event[][] {
  const sessions = new Map<string, Event[]>()
  for (const event of events.toSorted((a, b) => a.at - b.at)) {
    const session = ('use' in event && event.use.session) || event.key
    sessions.set(session, [...(sessions.get(session) ?? []), event])
  }
  const groups: Event[][] = []
  for (const own of sessions.values()) {
    const before = groups.at(-1)
    if (before && own[0].at - before[0].at < room) {
      before.push(...own)
    } else {
      groups.push([...own])
    }
  }
  return groups
}

/** One line for each agent or project, time from left to right. A number is how much happened there. */
export function Lanes({
  events,
  from,
  to,
  laneOf,
  whole,
  slot,
  onPick
}: {
  events: readonly Event[]
  from: number
  to: number
  laneOf: (event: Event) => string
  /** Several days, so the axis shows days instead of hours. */
  whole: boolean
  /** The keys of the picked number's events. */
  slot: ReadonlySet<string> | null
  onPick: (slot: ReadonlySet<string> | null) => void
}): React.JSX.Element {
  const describe = useDescribe()
  const locale = useIntlLocale()
  const [at, setAt] = useState<readonly Event[] | null>(null)
  const room = (to - from) / (useTab().narrow ? NARROW_ROOM : ROOM)
  const lanes = Map.groupBy(events, laneOf)
  const say = (own: readonly Event[]): string => {
    const uses = own.flatMap((event) => ('use' in event ? [event.use] : []))
    const changes = own.length - uses.length
    const what = [summary(uses), changes > 0 ? plural(changes, 'change') : ''].filter(Boolean)
    return own.length === 1
      ? `${describe(own[0])}, ${fullDate(own[0].at)}`
      : `${agentName(own[0].agent)}: ${what.join(' · ')}, ${fullDate(own[0].at)}`
  }
  const steps = whole ? 7 : 8
  const ticks = Array.from({ length: steps }, (_, i) => {
    const date = new Date(from + ((to - from) * i) / steps)
    return whole
      ? date.toLocaleDateString(locale, { weekday: 'short' })
      : date.toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit' })
  })
  return (
    <figure className="gbb-lanes" onPointerLeave={() => setAt(null)}>
      <figcaption>
        {at ? say(at) : 'Each number is a session and how much it did. Pick one to list only that.'}
      </figcaption>
      <div className="gbb-lane" aria-hidden>
        <span />
        <div className="gbb-ticks">
          {ticks.map((tick, i) => (
            <small key={i} style={{ left: `${(100 * i) / steps}%` }}>
              {tick}
            </small>
          ))}
        </div>
      </div>
      {[...lanes].map(([name, all]) => {
        const groups = groupsOf(all, room)
        const picked = groups.findIndex(([first]) => slot?.has(first.key))
        return (
          <div key={name} className="gbb-lane">
            <span title={name}>{name}</span>
            <div role="group" aria-label={name} onKeyDown={(event) => rove(event, false)}>
              {groups.map((own, i) => (
                <button
                  key={own[0].key}
                  type="button"
                  tabIndex={i === Math.max(0, picked) ? 0 : -1}
                  aria-pressed={i === picked}
                  aria-label={say(own)}
                  style={{ left: `${(100 * (own[0].at - from)) / (to - from)}%` }}
                  onPointerEnter={() => setAt(own)}
                  onFocus={() => setAt(own)}
                  onBlur={() => setAt(null)}
                  onClick={() => onPick(i === picked ? null : new Set(own.map(({ key }) => key)))}
                >
                  {count(own.length)}
                </button>
              ))}
            </div>
          </div>
        )
      })}
    </figure>
  )
}
