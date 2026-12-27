// Made-up notes and skills of a small shop, for the Brain's README film.
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { brainSlug, formatBrainNote } from '../../../src/shared/glidebox/brain/brain-note'
import type { BrainNoteDraft, BrainUse } from '../../../src/shared/glidebox/brain/brain-types'

type Row = [
  title: string,
  kind: BrainNoteDraft['kind'],
  by: string,
  description: string,
  body: string
]

const ROWS: Row[] = [
  [
    'Checkout tests need the fake bank',
    'pitfall',
    'claude',
    'Read before running or fixing a checkout test.',
    'Without it every payment test waits 30 seconds, then fails.\n\n```sh\npnpm bank:fake\npnpm test src/checkout\n```\n\nSee [[Run the payment tests]] and [[Payments]].'
  ],
  [
    'Payments',
    'fact',
    'you',
    'How money moves through the shop.',
    'One service talks to the bank: `src/pay`. Orders wait for its answer. See [[Orders]].'
  ],
  [
    'Orders',
    'fact',
    'you',
    'What an order is and which states it has.',
    'Draft, paid, packed, sent. Only [[Payments]] may set paid.'
  ],
  [
    'Run the payment tests',
    'how-to',
    'codex',
    'The commands for the payment tests.',
    'Start the fake bank first. Part of [[Payments]].'
  ],
  [
    'Prices are whole cents',
    'decision',
    'claude',
    'Read before any sum with money.',
    'No fractions, so no rounding errors. Used by [[Payments]] and [[Basket]].'
  ],
  [
    'A refund is a new payment',
    'decision',
    'you',
    'Why refunds never change an old payment.',
    'The old one stays as it was. See [[Payments]].'
  ],
  [
    'The bank answers twice',
    'pitfall',
    'claude',
    'The same payment can be reported two times.',
    'Check the payment number first. See [[Payments]] and [[Orders]].'
  ],
  [
    'Basket',
    'fact',
    'you',
    'Where the basket lives before checkout.',
    'In the browser until sign-in, then on the server. Becomes one of the [[Orders]].'
  ],
  [
    'Basket survives sign-in',
    'decision',
    'codex',
    'Both baskets are joined at sign-in.',
    'The newer amount wins. See [[Basket]] and [[Accounts]].'
  ],
  [
    'Empty basket has its own page',
    'fact',
    'claude',
    'What people see with nothing in the basket.',
    'Part of [[Basket]].'
  ],
  ['Accounts', 'fact', 'you', 'How people sign in.', 'By a link in an email. See [[Emails]].'],
  [
    'Sign-in links work once',
    'pitfall',
    'claude',
    'Mail scanners can use up a sign-in link.',
    'Ask for a click on the page. See [[Accounts]] and [[Emails]].'
  ],
  [
    'Emails',
    'fact',
    'you',
    'Every email the shop sends.',
    'Templates are in `emails/`. [[Orders]] send most of them.'
  ],
  [
    'Preview an email',
    'how-to',
    'codex',
    'See an email without sending it.',
    '`pnpm emails` opens all of them. See [[Emails]].'
  ],
  [
    'Stock',
    'fact',
    'you',
    'How the shop knows what is left.',
    'Counted when an order is paid. See [[Orders]].'
  ],
  [
    'Stock can go below zero',
    'pitfall',
    'codex',
    'Two people can buy the last one.',
    'The second order waits. See [[Stock]] and [[Payments]].'
  ],
  [
    'Stock is counted at night',
    'fact',
    'claude',
    'The nightly job that corrects the numbers.',
    'It runs at three. See [[Stock]].'
  ],
  ['Search', 'fact', 'you', 'How product search works.', 'An index that follows [[Stock]].'],
  [
    'Rebuild the search index',
    'how-to',
    'claude',
    'When search shows old products.',
    '`pnpm search:rebuild`, about a minute. See [[Search]].'
  ],
  [
    'Photos are resized on upload',
    'decision',
    'codex',
    'Three sizes, made once.',
    'The page picks one. Shown by [[Search]].'
  ],
  [
    'Release on Tuesday',
    'decision',
    'you',
    'When and how the shop goes live.',
    'Never before a weekend. See [[Payments]].'
  ],
  [
    'Commit messages say why',
    'how-to',
    'you',
    'How we write commits.',
    'One line, then the reason.'
  ]
]

/** Enough for the app to put its project on record; `makeNotes` then writes the rest. */
export const firstNote: BrainNoteDraft = {
  title: 'Payments',
  description: 'How money moves through the shop.',
  kind: 'fact',
  body: 'One service talks to the bank.'
}

const ago = (hours: number): string => new Date(Date.now() - hours * 3_600_000).toISOString()

/** Written as files, as the app lets nobody but agents sign a note with an agent's name. */
export function makeNotes(home: string): void {
  const brain = path.join(home, '.glidebox', 'brain')
  const [project] = readdirSync(path.join(brain, 'projects'))
  ROWS.forEach(([title, kind, by, description, body], i) => {
    const id = `${project}/${brainSlug(title)}`
    const note = {
      id,
      title,
      description,
      kind,
      status: 'active' as const,
      forEveryone: false,
      outside: false,
      by,
      session: null,
      evidence: null,
      created: ago(50 + i * 21),
      checked: ago(26 + i * 9),
      body,
      extra: {}
    }
    writeFileSync(path.join(brain, 'projects', `${id}.md`), formatBrainNote(note))
  })
  const uses = ['claude', 'codex', 'claude'].map((agent, i): BrainUse => ({
    at: ago(4 + (2 - i) * 7),
    session: `s-${i}`,
    agent,
    project,
    action: 'read',
    refs: [`note:${project}/${brainSlug(ROWS[0][0])}`],
    tokens: 40
  }))
  mkdirSync(path.join(brain, 'uses'), { recursive: true })
  writeFileSync(
    path.join(brain, 'uses', `${new Date().toISOString().slice(0, 7)}.jsonl`),
    `${uses.map((use) => JSON.stringify(use)).join('\n')}\n`
  )
}

export function makeSkills(home: string): void {
  for (const [name, line] of [
    ['write-tests', 'Write tests that fail for the right reason.'],
    ['design-review', 'Check a page against the design.'],
    ['release-notes', 'Turn commits into notes people read.'],
    ['database-migration', 'Change a table without stopping the shop.']
  ]) {
    const folder = path.join(home, '.claude', 'skills', name)
    mkdirSync(folder, { recursive: true })
    writeFileSync(
      path.join(folder, 'SKILL.md'),
      `---\nname: ${name}\ndescription: ${line}\n---\n\n${line}\n`
    )
  }
}
