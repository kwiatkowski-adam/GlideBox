// Invented notes about a garden planner, for the fixtures.
import type { BrainNote, BrainNoteKind } from '../../../../shared/glidebox/brain/brain-types'

export const HOME = '/Users/sam/.glidebox/brain'
export const ROOT = '/Users/sam/code/garden-planner'
export const P = 'garden-planner-6ef83f00fe'
export const Q = 'seed-shop-1b20c4d5aa'
export const ago = (hours: number): string => new Date(Date.now() - hours * 3_600_000).toISOString()

export const note = (
  id: string,
  title: string,
  kind: BrainNoteKind,
  body: string,
  more: Partial<BrainNote> = {}
): BrainNote => ({
  id,
  title,
  description: `Read this before work on ${title.toLowerCase()}.`,
  kind,
  status: 'active',
  forEveryone: false,
  outside: false,
  by: 'claude',
  session: 's-1',
  evidence: null,
  created: ago(200),
  checked: ago(90),
  body,
  extra: {},
  ...more
})

export const TOPICS = [
  'Watering',
  'Forecast',
  'Beds',
  'Seeds',
  'Harvest',
  'Accounts',
  'Payments',
  'Search',
  'Sync',
  'Photos',
  'Sharing',
  'Imports',
  'Reminders',
  'Maps',
  'Soil',
  'Pests',
  'Login',
  'Offline',
  'Charts',
  'Emails',
  'Widgets',
  'Exports'
]
export const PARTS = [
  'cache',
  'tests',
  'job',
  'form',
  'limits',
  'errors',
  'table',
  'dates',
  'units',
  'colours',
  'empty state',
  'retry',
  'keyboard',
  'copy',
  'rounding',
  'migration',
  'layout',
  'permissions'
]

/** Made-up notes that link like real ones: a few that many point to, most with one or two links, some alone. */
export function manyNotes(n: number): BrainNote[] {
  let state = 7
  const next = (): number => {
    state = (state * 48271) % 2147483647
    return state / 2147483647
  }
  const pick = <T>(from: readonly T[]): T => from[Math.floor(next() ** 1.6 * from.length)]
  const titles: string[] = []
  return Array.from({ length: n }, (_, i) => {
    const topic = i < TOPICS.length ? TOPICS[i] : pick(TOPICS)
    const title =
      i < TOPICS.length ? topic : `${topic} ${PARTS[Math.floor(next() * PARTS.length)]} ${i}`
    const links =
      i < TOPICS.length ? (next() < 0.8 ? [pick(TOPICS)] : []) : next() < 0.14 ? [] : [topic]
    if (links.length > 0 && next() < 0.34 && titles.length > 0) {
      links.push(titles[Math.floor(next() * titles.length)])
    }
    if (next() < 0.12) {
      links.push(pick(['write-tests', 'debugging', 'design-review', 'database-migration']))
    }
    titles.push(title)
    return note(
      `${next() < 0.05 ? 'global' : P}/n-${i}`,
      title,
      (['fact', 'how-to', 'decision', 'pitfall'] as const)[i % 4],
      `What holds for ${title.toLowerCase()}. ${links.map((name) => `See [[${name}]].`).join(' ')}`,
      { created: ago(i * 3), checked: ago(i * 2) }
    )
  })
}

export const ownNotes: BrainNote[] = [
  note(
    `${P}/frost-check`,
    'The frost check needs local time',
    'pitfall',
    'The API returns **UTC**. Convert before comparing with sunset.\n\nSee [[Forecast API limits]] and [[Run the forecast tests]].',
    { evidence: 'src/forecast/frost.test.ts' }
  ),
  note(
    `${P}/api-limits`,
    'Forecast API limits',
    'fact',
    '60 calls an hour. The cache in `src/forecast/cache.ts` keeps answers for ten minutes.'
  ),
  note(
    `${P}/forecast-tests`,
    'Run the forecast tests',
    'how-to',
    '```sh\npnpm test src/forecast\n```\n\nThey need no network. Related: [[The frost check needs local time]].'
  ),
  note(
    `${P}/beds-in-cm`,
    'Beds are stored in centimetres',
    'decision',
    'Whole centimetres, so no rounding. Shown in the unit the person picked. See [[Units]].',
    { by: 'codex' }
  ),
  note(
    `${P}/units`,
    'Units',
    'fact',
    'One helper converts all of them. Used by [[Beds are stored in centimetres]].',
    { by: 'you' }
  ),
  note(`${Q}/prices`, 'Prices are in cents', 'decision', 'Never use floats for money.'),
  note(`global/short-commits`, 'Commit messages say why', 'how-to', 'One line, then the reason.', {
    by: 'you'
  }),
  note(
    `${P}/watering`,
    'Watering skips rainy days',
    'fact',
    'The job reads the [[Forecast API limits]] cache first.',
    { status: 'review', outside: true }
  ),
  note(`${P}/port-taken`, 'Port 5173 may be taken', 'pitfall', 'Start with `--port 0`.', {
    status: 'review',
    forEveryone: true,
    by: 'codex'
  })
]
