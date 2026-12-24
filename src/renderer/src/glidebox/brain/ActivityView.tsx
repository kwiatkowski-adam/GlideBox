import { useMemo, useState } from 'react'
import { ArrowLeft } from 'lucide-react'
import { VirtualizedList } from '@/components/ui/virtualized-list'
import { extractIpcErrorMessage } from '@/runtime/errors/ipc-error'
import type { BrainChange, BrainUse } from '../../../../shared/glidebox/brain/brain-types'
import { choose, keyOfUse, undo, useTab } from './brain-actions'
import { brain, patchBrainTab, useAsk } from './brain-state'
import {
  agentName,
  Answer,
  Choices,
  count,
  Empty,
  KindIcon,
  kindOf,
  plural,
  Tool,
  useProjectName,
  useTitles,
  VERBS,
  When
} from './BrainParts'
import { GraphScene } from './GraphView'
import { ReplayBar, useReplay } from './Replay'
import { TextDiff } from './TextDiff'

export function ActivityView(): React.JSX.Element {
  const { tabId, state } = useTab()
  if (state.activity === 'used' && state.session) {
    return <Session key={state.session} id={state.session} />
  }
  if (state.activity === 'changes' && state.change) {
    return <Change key={state.change} id={state.change} />
  }
  return (
    <div className="gbb-list">
      <div className="gbb-subbar">
        <Choices
          label="What to show"
          options={[
            ['used', 'Used by agents'],
            ['changes', 'Changes to notes']
          ]}
          value={state.activity}
          onChange={(activity) => patchBrainTab(tabId, { activity })}
        />
      </div>
      {state.activity === 'used' ? <Sessions /> : <Changes />}
    </div>
  )
}

// ---- What agents got

type SessionGroup = { id: string | null; uses: BrainUse[] }

/** Newest session first; uses without a session stand alone by agent and project. */
function bySession(uses: readonly BrainUse[]): SessionGroup[] {
  const groups = new Map<string, SessionGroup>()
  for (const use of uses) {
    const key = use.session ?? `${use.agent} ${use.project}`
    const group = groups.get(key) ?? { id: use.session, uses: [] }
    group.uses.push(use)
    groups.set(key, group)
  }
  return [...groups.values()]
}

const sizeOf = (uses: readonly BrainUse[]): number =>
  uses.reduce((sum, { tokens }) => sum + tokens, 0)

function Sessions(): React.JSX.Element {
  const { tabId, live } = useTab()
  const uses = useAsk('uses', () => brain().uses(), live)
  const projectName = useProjectName()
  const [scroller, setScroller] = useState<HTMLDivElement | null>(null)
  const groups = useMemo(() => bySession(uses.value ?? []), [uses.value])
  return (
    <Answer asked={uses}>
      {() =>
        groups.length === 0 ? (
          <Empty title="No agent has used the Brain yet." />
        ) : (
          <div
            ref={setScroller}
            className="gbf-scroll scrollbar-sleek gbb-rows"
            role="listbox"
            tabIndex={0}
            aria-label="Agent sessions"
          >
            <VirtualizedList
              rows={groups}
              getRowKey={({ id, uses: [first] }) => id ?? `${first.agent} ${first.project}`}
              scrollElement={scroller}
              estimateRowHeightPx={46}
              renderRow={({ id, uses: own }) => (
                <button
                  key={id ?? `${own[0].agent} ${own[0].project}`}
                  type="button"
                  role="option"
                  tabIndex={-1}
                  aria-selected={false}
                  className="gbb-row"
                  disabled={id === null}
                  onClick={() => patchBrainTab(tabId, { session: id })}
                >
                  <span className="gbb-names">
                    <span>
                      {agentName(own[0].agent)} in {projectName(own[0].project)}
                    </span>
                    <small>{summary(own)}</small>
                  </span>
                  <small title="Size of everything it got from the Brain">
                    {plural(sizeOf(own), 'token')}
                  </small>
                  <small className="gbb-end">
                    <When at={own[0].at} />
                  </small>
                </button>
              )}
            />
          </div>
        )
      }
    </Answer>
  )
}

export function summary(uses: readonly BrainUse[]): string {
  const of = (action: BrainUse['action']): number =>
    uses.filter((use) => use.action === action).length
  return [
    [of('search'), 'searched'],
    [of('read'), 'opened'],
    [of('hint'), 'pointed to'],
    [of('stuck'), 'pointed to after an error'],
    [of('save'), 'saved']
  ]
    .filter(([n]) => n !== 0)
    .map(([n, word]) => `${count(Number(n))} ${word}`)
    .join(' · ')
}

/** One session from its first step to its last, in a list and in the graph. */
function Session({ id }: { id: string }): React.JSX.Element {
  const { tabId, live, narrow } = useTab()
  const asked = useAsk(`uses ${id}`, () => brain().uses(id), live)
  const steps = useMemo(() => (asked.value ?? []).toReversed(), [asked.value])
  const replay = useReplay(steps)
  const projectName = useProjectName()
  const [first] = steps
  return (
    <div className="gbb-list">
      <div className="gbb-subbar">
        <Tool
          label="All sessions (Esc)"
          onClick={() => patchBrainTab(tabId, { session: null, chosen: null })}
        >
          <ArrowLeft />
        </Tool>
        <span className="gbb-title">
          {first
            ? `What ${agentName(first.agent)} used in ${projectName(first.project)}`
            : 'What this session used'}
        </span>
        <small>{first ? plural(sizeOf(steps), 'token') : null}</small>
      </div>
      <Answer asked={asked}>
        {() =>
          steps.length === 0 ? (
            <Empty title="This session has not used the Brain." />
          ) : (
            <div className="gbb-session" data-narrow={narrow ? '' : undefined}>
              <ol className="gbf-scroll scrollbar-sleek gbb-steps" aria-label="Steps">
                {steps.map((use, i) => (
                  <Step
                    key={keyOfUse(use)}
                    use={use}
                    state={i === replay.at ? 'now' : i < replay.at ? 'past' : 'next'}
                    onPick={() => replay.go(i)}
                  />
                ))}
              </ol>
              <div className="gbb-session-mind">
                <GraphScene uses={steps} at={replay.at} mind />
                <ReplayBar uses={steps} replay={replay} />
              </div>
            </div>
          )
        }
      </Answer>
    </div>
  )
}

function Step({
  use,
  state,
  onPick
}: {
  use: BrainUse
  state: 'past' | 'now' | 'next'
  onPick: () => void
}): React.JSX.Element {
  const tab = useTab()
  const title = useTitles()
  return (
    <li data-state={state} aria-current={state === 'now' ? 'step' : undefined}>
      <button type="button" className="gbb-step" onClick={onPick}>
        <span>
          {VERBS[use.action]}
          {use.query ? ` “${use.query}”` : ''}
        </span>
        <small>
          <When at={use.at} />
        </small>
      </button>
      <span className="gbb-links">
        {use.refs.map((ref) => (
          <button
            key={ref}
            type="button"
            className="gbb-link"
            dir="auto"
            onClick={() => void choose(tab, ref)}
          >
            <KindIcon kind={kindOf(ref)} />
            {title(ref)}
          </button>
        ))}
        {use.refs.length === 0 ? <small>Nothing found</small> : null}
      </span>
    </li>
  )
}

// ---- Changes to notes

const DID: Record<BrainChange['action'], string> = {
  save: 'saved',
  edit: 'changed',
  accept: 'accepted',
  decline: 'declined',
  share: 'shared with every project',
  delete: 'deleted',
  confirm: 'confirmed',
  undo: 'undid a change to'
}

/** The title is in the text; the note itself may be gone. */
function changedTitle({ files }: BrainChange): string {
  const text = files.map(({ after, before }) => after ?? before).find(Boolean) ?? ''
  const line = /^title:[ \t]*(.+)$/m.exec(text)?.[1]?.trim()
  const slug = files[0]?.note.split('/').at(-1)?.replaceAll('-', ' ') ?? 'a note'
  return line ? line.replace(/^(["'])(.*)\1$/, '$2') : slug
}

export function ChangeRow({
  change,
  onOpen
}: {
  change: BrainChange
  onOpen: () => void
}): React.JSX.Element {
  const projectName = useProjectName()
  return (
    <button
      type="button"
      role="option"
      tabIndex={-1}
      aria-selected={false}
      className="gbb-row"
      onClick={onOpen}
    >
      <span className="gbb-names">
        <span dir="auto">
          {agentName(change.by)} {DID[change.action]} <em>{changedTitle(change)}</em>
        </span>
        <small>{projectName(change.files[0]?.note.split('/')[0] ?? null)}</small>
      </span>
      <small>
        <When at={change.at} />
      </small>
    </button>
  )
}

function Changes(): React.JSX.Element {
  const { tabId, live } = useTab()
  const history = useAsk('history', () => brain().history(), live)
  return (
    <Answer asked={history}>
      {(changes) =>
        changes.length === 0 ? (
          <Empty title="No note has changed yet." />
        ) : (
          <div
            className="gbf-scroll scrollbar-sleek gbb-rows"
            role="listbox"
            tabIndex={0}
            aria-label="Changes"
          >
            {changes.map((change) => (
              <ChangeRow
                key={change.id}
                change={change}
                onOpen={() => patchBrainTab(tabId, { change: change.id })}
              />
            ))}
          </div>
        )
      }
    </Answer>
  )
}

function Change({ id }: { id: string }): React.JSX.Element {
  const { tabId, live } = useTab()
  const history = useAsk('history', () => brain().history(), live)
  const [refused, setRefused] = useState<string | null>(null)
  return (
    <div className="gbb-list">
      <Answer asked={history}>
        {(changes) => {
          const change = changes.find((other) => other.id === id)
          return (
            <>
              <div className="gbb-subbar">
                <Tool
                  label="All changes (Esc)"
                  onClick={() => patchBrainTab(tabId, { change: null })}
                >
                  <ArrowLeft />
                </Tool>
                {change ? (
                  <>
                    <span className="gbb-title" dir="auto">
                      {agentName(change.by)} {DID[change.action]} “{changedTitle(change)}”
                    </span>
                    <small>
                      <When at={change.at} />
                    </small>
                    <button
                      type="button"
                      className="gbb-do"
                      onClick={() =>
                        void undo(change.id).catch((error) =>
                          setRefused(extractIpcErrorMessage(error, 'This cannot be undone.'))
                        )
                      }
                    >
                      Undo
                    </button>
                  </>
                ) : null}
              </div>
              {refused ? (
                <p className="gbb-notice" role="alert">
                  {refused}
                </p>
              ) : null}
              <div className="gbf-scroll scrollbar-sleek gbb-page-body">
                {change ? (
                  change.files.map(({ note, before, after }) => (
                    <section key={note}>
                      <h4>
                        {before === null ? 'New: ' : after === null ? 'Removed: ' : ''}
                        {note}
                      </h4>
                      <TextDiff before={before ?? ''} after={after ?? ''} />
                    </section>
                  ))
                ) : (
                  <Empty title="This change is no longer on record." />
                )}
              </div>
            </>
          )
        }}
      </Answer>
    </div>
  )
}
