// An invented project and an engine that keeps its notes in memory, for the fixtures only.
import { linkTargets } from '../../../../shared/glidebox/brain/brain-links'
import type {
  BrainChange,
  BrainItem,
  BrainNote,
  BrainUse
} from '../../../../shared/glidebox/brain/brain-types'

export { ROOT } from './brain-demo-notes'
import { HOME, ROOT, P, Q, ago, note, ownNotes, manyNotes } from './brain-demo-notes'

export function makeEngine(size: number): NonNullable<Window['api']['glidebox']>['brain'] {
  let notes: BrainNote[] = [...ownNotes, ...manyNotes(size)]
  const files: BrainItem[] = [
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
  const itemOf = (n: BrainNote): BrainItem => ({
    ref: `note:${n.id}`,
    kind: 'note',
    title: n.title,
    line: n.description,
    tokens: 60 + Math.round(n.body.length / 4),
    path: `${HOME}/${n.id}.md`
  })
  const items = (cwd: string): BrainItem[] => {
    const own = cwd === ROOT ? P : Q
    return [
      ...notes
        .filter(
          (n) => n.status === 'active' && (n.id.startsWith(own) || n.id.startsWith('global/'))
        )
        .map(itemOf),
      ...files
    ]
  }
  const agents = ['claude', 'codex', 'gemini']
  const refs = [
    `note:${P}/frost-check`,
    'skill:write-tests',
    `note:${P}/api-limits`,
    'doc:docs/forecast.md#Details',
    `note:${P}/forecast-tests`,
    'memory:preferences.md',
    'skill:debugging',
    `note:${P}/beds-in-cm`,
    ...notes.slice(9, 60).map((n) => `note:${n.id}`)
  ]
  const uses: BrainUse[] = Array.from({ length: 160 }, (_, i): BrainUse => {
    const session = Math.floor(i / 8)
    const action = i % 8 === 0 ? 'save' : (['search', 'read', 'read', 'hint'] as const)[i % 4]
    const at = refs.slice(
      (i * 5) % refs.length,
      ((i * 5) % refs.length) + (action === 'search' ? 3 : 1)
    )
    return {
      at: ago(session * 11 + (i % 8) * 0.2 + 0.1),
      session: `s-${session}`,
      agent: agents[session % 3],
      project: session % 4 === 3 ? Q : P,
      action,
      refs: at,
      tokens: 120 + ((i * 53) % 500),
      ...(action === 'search'
        ? { query: ['how do we test the frost warning', 'units for beds', 'forecast limit'][i % 3] }
        : {})
    }
  })
  let history: BrainChange[] = notes.slice(0, 6).map((n, i) => ({
    id: `c${i}`,
    at: ago(20 + i * 30),
    by: n.by,
    action: i === 1 ? 'edit' : 'save',
    files: [
      {
        note: n.id,
        before: i === 1 ? `title: ${n.title}\n\n30 calls an hour.` : null,
        after: textOf(n)
      }
    ]
  }))
  const listeners = new Set<() => void>()
  const put = (id: string, after: BrainNote | null, action: BrainChange['action']): void => {
    const before = notes.find((n) => n.id === id)
    notes = [...(after ? [after] : []), ...notes.filter((n) => n.id !== id)]
    undoTo.set(`c${history.length}`, before ?? null)
    history = [
      {
        id: `c${history.length}`,
        at: new Date().toISOString(),
        by: 'you',
        action,
        files: [
          { note: id, before: before ? textOf(before) : null, after: after ? textOf(after) : null }
        ]
      },
      ...history
    ]
    listeners.forEach((say) => say())
  }
  const undoTo = new Map<string, BrainNote | null>()
  const find = (id: string): BrainNote => {
    const found = notes.find((n) => n.id === id)
    if (!found) {
      throw new Error('This note is gone.')
    }
    return found
  }
  return {
    overview: async (cwd) => {
      const all = items(cwd)
      const of = (kind: BrainItem['kind']): number =>
        all.filter((item) => item.kind === kind).length
      return {
        on: false,
        home: HOME,
        items: { skill: of('skill'), note: of('note'), memory: of('memory'), doc: of('doc') },
        review: notes.filter((n) => n.status === 'review' || n.forEveryone).length,
        projects: [
          [P, 'garden-planner', ROOT],
          [Q, 'seed-shop', '/Users/sam/code/seed-shop']
        ].map(([id, name, root]) => ({
          id,
          name,
          root,
          notes: notes.filter((n) => n.id.startsWith(id)).length
        }))
      }
    },
    items: async (cwd) => items(cwd),
    search: async (cwd, query) =>
      items(cwd).filter(({ title, line }) =>
        `${title} ${line}`.toLowerCase().includes(query.toLowerCase())
      ),
    read: async (cwd, ref) => {
      const item = items(cwd).find((other) => other.ref === ref || other.ref.split('#')[0] === ref)
      if (!item) {
        throw new Error('This entry is gone.')
      }
      return {
        ...item,
        folder: item.path.replace(/\/[^/]*$/, ''),
        text: `# ${item.title}\n\n${item.line}\n\n- Sample text for this demo`
      }
    },
    note: async (id) => notes.find((n) => n.id === id) ?? null,
    save: async (cwd, draft, update) => {
      const id =
        update ??
        `${cwd === ROOT ? P : Q}/${draft.title.toLowerCase().replaceAll(/[^\p{L}\p{N}]+/gu, '-')}`
      const now = new Date().toISOString()
      const saved = {
        ...note(id, draft.title, draft.kind, draft.body, {
          by: 'you',
          session: null,
          created: now
        }),
        ...(update ? find(update) : {}),
        ...draft,
        checked: now
      }
      put(id, saved, update ? 'edit' : 'save')
      return saved
    },
    remove: async (id) => put(id, null, 'delete'),
    confirm: async (id) => put(id, { ...find(id), checked: new Date().toISOString() }, 'confirm'),
    waiting: async () => notes.filter((n) => n.status === 'review' || n.forEveryone),
    decide: async (id, decision) => {
      const now = find(id)
      const after =
        decision === 'decline' && now.status === 'review'
          ? null
          : { ...now, status: 'active' as const, forEveryone: false }
      put(id, after, decision)
      return after
    },
    history: async (id) =>
      history.filter((change) => !id || change.files.some((file) => file.note === id)),
    undo: async (id) => {
      const change = history.find((other) => other.id === id)
      const before = undoTo.get(id)
      if (!change || before === undefined) {
        throw new Error('This sample change cannot be undone. Changes you make in the demo can.')
      }
      put(change.files[0].note, before, 'undo')
      return history[0]
    },
    check: async () => [
      { kind: 'evidence-gone', note: `${P}/frost-check`, about: 'src/forecast/frost.test.ts' },
      { kind: 'broken-link', note: `${P}/units`, about: 'Rounding' }
    ],
    graph: async (cwd) => {
      const all = items(cwd)
      const target = linkTargets(all)
      const nodes = new Map(
        all.map(({ ref, kind, title }) => [
          ref.split('#')[0],
          {
            ref: ref.split('#')[0],
            kind,
            title: title.split(' › ')[0],
            project: ref.startsWith('note:') ? ref.slice(5).split('/')[0] : null
          }
        ])
      )
      const links = notes.flatMap((n) =>
        [...n.body.matchAll(/\[\[(.+?)\]\]/g)].flatMap(([, name]) => {
          const to = target(name)
          return to && nodes.has(`note:${n.id}`) ? [{ from: `note:${n.id}`, to }] : []
        })
      )
      const linked = new Set(links.flatMap(({ from, to }) => [from, to]))
      return {
        nodes: [...nodes.values()].filter(({ ref, kind }) => kind !== 'doc' || linked.has(ref)),
        links
      }
    },
    uses: async (session) =>
      uses
        .filter((use) => !session || use.session === session)
        .toSorted((a, b) => b.at.localeCompare(a.at)),
    stats: async () => ({
      days: uses.map(({ at, project, agent, action, tokens }) => {
        const day = new Date(at)
        return {
          day: `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`,
          project,
          agent,
          action,
          tokens,
          count: 1
        }
      }),
      entries: refs.map((ref) => {
        const own = uses.filter((use) => use.refs.includes(ref))
        const opened = own.filter(({ action }) => action === 'read').length
        return { ref, opened, shown: own.length - opened, last: own[0]?.at ?? ago(1) }
      })
    }),
    reveal: async () => {},
    onChanged: (callback) => {
      listeners.add(callback)
      return () => listeners.delete(callback)
    }
  }
}

const textOf = (n: BrainNote): string => `title: ${n.title}\nkind: ${n.kind}\n\n${n.body}`
