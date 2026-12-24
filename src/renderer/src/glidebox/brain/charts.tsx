import { useState } from 'react'
import { getIntlLocale } from '@/i18n/i18n'
import type { BrainStats, BrainUse } from '../../../../shared/glidebox/brain/brain-types'
import { count, plural, rove } from './BrainParts'

export type Day = {
  day: string
  total: number
  actions: Partial<Record<BrainUse['action'], number>>
}

const two = (n: number): string => String(n).padStart(2, '0')
export const dayKey = (date: Date): string =>
  `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`

export const today = (): string => dayKey(new Date())

/** Midnight at the start of a day in local time. */
export const dayStart = (day: string): Date => new Date(`${day}T00:00:00`)

/** The last `n` days up to today, each with what agents did; quiet days are there too. */
export function lastDays(rows: BrainStats['days'], n: number): Day[] {
  const today = new Date()
  const days = Array.from({ length: n }, (_, i): Day => {
    const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() - (n - 1 - i))
    return { day: dayKey(date), total: 0, actions: {} }
  })
  const byDay = new Map(days.map((day) => [day.day, day]))
  for (const { day, action, count: uses } of rows) {
    const found = byDay.get(day)
    if (found) {
      found.total += uses
      found.actions[action] = (found.actions[action] ?? 0) + uses
    }
  }
  return days
}

const WORDS: readonly [BrainUse['action'], string][] = [
  ['search', 'searched'],
  ['read', 'opened'],
  ['hint', 'pointed to'],
  ['stuck', 'pointed to after an error'],
  ['save', 'saved']
]

export const dayName = (day: string, style: 'short' | 'long' = 'long'): string =>
  dayStart(day).toLocaleDateString(
    getIntlLocale(),
    style === 'short'
      ? { day: 'numeric', month: 'short' }
      : { weekday: 'long', day: 'numeric', month: 'long' }
  )

export function describeDay({ day, total, actions }: Day): string {
  const parts = WORDS.flatMap(([action, word]) =>
    actions[action] ? [`${count(actions[action])} ${word}`] : []
  )
  return `${dayName(day)}: ${total === 0 ? 'not used' : parts.join(', ')}`
}

/** A bar for each day; the line above says what the one under the pointer or the focus holds. */
export function DayBars({
  days,
  onPick,
  rest
}: {
  days: readonly Day[]
  onPick?: (day: string) => void
  /** What the line says while no bar is pointed at. */
  rest: string
}): React.JSX.Element {
  const [at, setAt] = useState<number | null>(null)
  const most = Math.max(1, ...days.map(({ total }) => total))
  return (
    <figure className="gbb-bars">
      <figcaption>{at === null ? rest : describeDay(days[at])}</figcaption>
      <div
        className="gbb-bars-plot"
        role="group"
        aria-label="Uses by day"
        onPointerLeave={() => setAt(null)}
        onKeyDown={(event) => rove(event, false)}
      >
        <span className="gbb-axis">{count(most)}</span>
        {days.map((day, i) => (
          <button
            key={day.day}
            type="button"
            aria-label={describeDay(day)}
            tabIndex={i === (at ?? days.length - 1) ? 0 : -1}
            data-on={at === i ? '' : undefined}
            onPointerEnter={() => setAt(i)}
            onFocus={() => setAt(i)}
            onBlur={() => setAt(null)}
            onClick={() => onPick?.(day.day)}
          >
            <i style={{ height: `${(100 * day.total) / most}%` }} />
          </button>
        ))}
      </div>
      <div className="gbb-bars-ends">
        <span>{days[0] ? dayName(days[0].day, 'short') : ''}</span>
        <span>Today</span>
      </div>
    </figure>
  )
}

/** The same days in one line of text height, for a row of a list. */
export function Spark({ days, label }: { days: readonly Day[]; label: string }): React.JSX.Element {
  const most = Math.max(1, ...days.map(({ total }) => total))
  return (
    <span className="gbb-spark" role="img" aria-label={label}>
      {days.map(({ day, total }) => (
        <i
          key={day}
          style={{ height: `${Math.max(total > 0 ? 14 : 5, (100 * total) / most)}%` }}
          data-none={total === 0 ? '' : undefined}
        />
      ))}
    </span>
  )
}

export type Ranked = {
  key: string
  name: React.ReactNode
  value: number
  title?: string
  onPick?: () => void
}

/** The most first. The number is the value; the bar compares it with the others. */
export function RankBars({ rows }: { rows: readonly Ranked[] }): React.JSX.Element {
  const most = Math.max(1, ...rows.map(({ value }) => value))
  return (
    <ol className="gbb-ranks">
      {rows.map(({ key, name, value, title, onPick }) => (
        <li key={key}>
          <button type="button" title={title} disabled={!onPick} onClick={onPick}>
            <span className="gbb-rank-name">{name}</span>
            <span className="gbb-rank-bar">
              <i style={{ width: `${(100 * value) / most}%` }} />
            </span>
            <b>{count(value)}</b>
          </button>
        </li>
      ))}
    </ol>
  )
}

const WEEKS = 13
/** Monday is 0. */
const weekdayNow = (): number => (new Date().getDay() + 6) % 7

/** Thirteen weeks, as long as uses are kept, one square a day. */
export function Heatmap({
  rows,
  chosen,
  onPick
}: {
  rows: BrainStats['days']
  chosen: string | null
  onPick: (day: string) => void
}): React.JSX.Element {
  // Monday first; the last column holds today.
  const weekday = weekdayNow()
  const days = lastDays(rows, (WEEKS - 1) * 7 + weekday + 1)
  const most = Math.max(1, ...days.map(({ total }) => total))
  const [at, setAt] = useState<Day | null>(null)
  const busy = days.filter(({ total }) => total > 0).length
  return (
    <figure className="gbb-heat">
      <figcaption>
        {at ? describeDay(at) : `Used on ${plural(busy, 'day')} in ${WEEKS} weeks`}
      </figcaption>
      <div
        className="gbb-heat-days"
        role="group"
        aria-label="Uses by day"
        onPointerLeave={() => setAt(null)}
        onKeyDown={(event) => rove(event, false, 7)}
      >
        {days.map((day, i) => (
          <button
            key={day.day}
            type="button"
            aria-label={describeDay(day)}
            tabIndex={(at ? at.day === day.day : i === days.length - 1) ? 0 : -1}
            aria-pressed={chosen === day.day}
            data-level={day.total === 0 ? 0 : Math.ceil((4 * day.total) / most)}
            onPointerEnter={() => setAt(day)}
            onFocus={() => setAt(day)}
            onBlur={() => setAt(null)}
            onClick={() => onPick(day.day)}
          />
        ))}
      </div>
      <div className="gbb-heat-key" aria-hidden>
        Less
        {[0, 1, 2, 3, 4].map((level) => (
          <i key={level} data-level={level} />
        ))}
        More
      </div>
    </figure>
  )
}
