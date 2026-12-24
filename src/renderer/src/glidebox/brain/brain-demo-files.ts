// The skills, docs and earlier work of the invented project, for the fixtures only.
import type { BrainItem, BrainNote } from '../../../../shared/glidebox/brain/brain-types'
import { note, P, ROOT } from './brain-demo-notes'

export const WORK = `1. Primary Request and Intent:
Warn about frost a day earlier.

2. What was tried:
- Asking the forecast twice a day. The limit is 30 calls an hour, so it was dropped.

3. Next step:
Read the minimum of the coming night in \`src/forecast/frost.ts\`.`

export const files: BrainItem[] = [
  ...[
    'release-notes',
    'write-tests',
    'design-review',
    'database-migration',
    'accessibility',
    'debugging',
    'refactor',
    'translate'
  ].map((name): BrainItem => ({
    ref: `skill:${name}`,
    kind: 'skill',
    title: name,
    line: `How to do ${name.replace('-', ' ')} here.`,
    tokens: 900,
    path: `/Users/sam/.claude/skills/${name}/SKILL.md`
  })),
  ...['preferences', 'team-words', 'project-goals'].map((name): BrainItem => ({
    ref: `memory:${name}.md`,
    kind: 'memory',
    title: name,
    line: 'Kept by the agent.',
    tokens: 140,
    path: `/Users/sam/memory/${name}.md`
  })),
  ...[
    'README',
    'docs/architecture',
    'docs/forecast',
    'docs/planting-calendar',
    'docs/deploy'
  ].flatMap((doc) =>
    ['Overview', 'Setup', 'Details'].map((part): BrainItem => ({
      ref: `doc:${doc}.md#${part}`,
      kind: 'doc',
      title: `${doc} › ${part}`,
      line: `${part} of ${doc}.`,
      tokens: 320,
      path: `${ROOT}/${doc}.md`
    }))
  )
]

export const demoRecords: BrainNote[] = [
  {
    ...note(`${P}/2026-05-04-frost-warning-1a2b3c4d`, 'Frost warning comes too late', 'fact', WORK),
    description: 'Work of 2026-05-04, src/forecast/frost.ts',
    session: 's-0'
  },
  {
    ...note(`${P}/2026-05-02-seed-prices-5e6f7a8b`, 'Read seed prices from the shop', 'fact', WORK),
    description: 'Work of 2026-05-02, src/shop/prices.ts',
    status: 'review',
    outside: true
  }
]
