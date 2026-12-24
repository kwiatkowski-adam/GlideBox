import { ArrowLeft } from 'lucide-react'
import type { BrainNote } from '../../../../shared/glidebox/brain/brain-types'
import { acceptRecord, decide, removeRecord, useOverview, useTab } from './brain-actions'
import { brain, patchBrainTab, showView, useAsk } from './brain-state'
import { BrainMarkdown } from './BrainMarkdown'
import {
  agentName,
  Answer,
  Choices,
  count,
  Empty,
  NOTE_KINDS,
  Tool,
  useProjectName,
  When
} from './BrainParts'
import { Fact } from './EntryPage'
import { TextDiff } from './TextDiff'

/** A note, or what a session said of its work: that is never shared, only let through or deleted. */
type Waits = { ref: string; note: BrainNote }
const isRecord = ({ ref }: Waits): boolean => ref.startsWith('record:')

export function ReviewView(): React.JSX.Element {
  const { cwd, live } = useTab()
  const waiting = useAsk('waiting', () => brain().waiting(), live)
  const records = useAsk(`records ${cwd}`, () => brain().records(cwd), live).value
  return (
    <div className="gbb-list">
      <ReviewSwitch />
      <Answer asked={waiting}>
        {(notes) => {
          const all: Waits[] = [
            ...notes.map((note) => ({ ref: `note:${note.id}`, note })),
            ...(records ?? [])
              .filter(({ status }) => status === 'review')
              .map((note) => ({ ref: `record:${note.id}`, note }))
          ]
          return all.length === 0 ? <Empty title="Nothing waits for you." /> : <Notes waits={all} />
        }}
      </Answer>
    </div>
  )
}

/** What waits for a decision, and what in the notes may be wrong: both need a person. */
export function ReviewSwitch(): React.JSX.Element {
  const { tabId, cwd, live, state } = useTab()
  const problems = useAsk(`check ${cwd}`, () => brain().check(cwd), live).value?.length
  const waiting = useOverview().value?.review
  const named = (name: string, n: number | undefined): string => (n ? `${name} ${count(n)}` : name)
  return (
    <div className="gbb-subbar">
      <Choices
        label="What to review"
        options={[
          ['review', named('To decide', waiting)],
          ['check', named('Problems', problems)]
        ]}
        value={state.view === 'check' ? 'check' : 'review'}
        onChange={(view) => showView(tabId, view)}
      />
    </div>
  )
}

function Notes({ waits }: { waits: Waits[] }): React.JSX.Element {
  const { tabId, state, narrow } = useTab()
  const projectName = useProjectName()
  const picked = waits.find(({ ref }) => ref === state.chosen)
  // With room for both, one is always open.
  const open = picked ?? (narrow ? undefined : waits[0])
  const show = (one: Waits | undefined): void => patchBrainTab(tabId, { chosen: one?.ref ?? null })
  const next = (): void => {
    const at = open ? waits.indexOf(open) : -1
    show(waits[at + 1] ?? waits[at - 1])
  }
  const back = narrow ? () => show(undefined) : undefined
  return (
    <div className="gbb-split">
      {narrow && open ? null : (
        <div
          className="gbb-list gbf-scroll scrollbar-sleek gbb-rows"
          role="listbox"
          tabIndex={0}
          aria-label="Notes that wait for you"
        >
          {waits.map((one) => {
            const { ref, note } = one
            return (
              <button
                key={ref}
                type="button"
                role="option"
                tabIndex={-1}
                aria-selected={one === open}
                data-ref={ref}
                className="gbb-row"
                onClick={() => show(one)}
              >
                <span className="gbb-names">
                  <span dir="auto">{note.title}</span>
                  <small>
                    {isRecord(one)
                      ? 'Earlier work with content from outside'
                      : note.status === 'review'
                        ? 'From outside'
                        : 'Suggested for every project'}{' '}
                    · {projectName(note.id.split('/')[0])}
                  </small>
                </span>
                <small>
                  <When at={note.created} />
                </small>
              </button>
            )
          })}
        </div>
      )}
      {open ? (
        isRecord(open) ? (
          <RecordDecision key={open.ref} note={open.note} back={back} />
        ) : (
          <Decision key={open.ref} note={open.note} back={back} next={next} />
        )
      ) : null}
    </div>
  )
}

function RecordDecision({ note, back }: { note: BrainNote; back?: () => void }): React.JSX.Element {
  const tab = useTab()
  return (
    <article className="gbb-page" aria-label="Earlier work to review">
      <BackBar back={back} />
      <div className="gbf-scroll scrollbar-sleek gbb-page-body">
        <header>
          <h2 dir="auto">{note.title}</h2>
          <p dir="auto">{note.description}</p>
        </header>
        <p className="gbb-notice">
          A summary {agentName(note.by)} wrote of a chat that also read the web or other tools. No
          agent can read this yet.
        </p>
        <BrainMarkdown text={note.body} outside />
      </div>
      <footer className="gbb-decide">
        <button
          type="button"
          className="gbb-do"
          data-main
          onClick={() => void acceptRecord(tab, note.id)}
        >
          Accept
        </button>
        <button
          type="button"
          className="gbb-do"
          onClick={() => void removeRecord(tab, note.id, note.title)}
        >
          Delete
        </button>
      </footer>
    </article>
  )
}

const BackBar = ({ back }: { back?: () => void }): React.JSX.Element | null =>
  back ? (
    <div className="gbb-page-bar">
      <Tool label="Back to the list (Esc)" onClick={back}>
        <ArrowLeft />
      </Tool>
    </div>
  ) : null

function Decision({
  note,
  back,
  next
}: {
  note: BrainNote
  back?: () => void
  next: () => void
}): React.JSX.Element {
  const { live } = useTab()
  const projectName = useProjectName()
  const outside = note.status === 'review'
  const updates = typeof note.extra.updates === 'string' ? note.extra.updates : null
  const old = useAsk(
    updates ? `note ${updates}` : null,
    () => brain().note(updates ?? ''),
    live
  ).value
  const project = projectName(note.id.split('/')[0])
  const run = (decision: 'accept' | 'share' | 'decline') => () =>
    void decide(note, decision).then((after) => after !== undefined && next())
  return (
    <article className="gbb-page" aria-label="Note to review">
      <BackBar back={back} />
      <div className="gbf-scroll scrollbar-sleek gbb-page-body">
        <header>
          <h2 dir="auto">{note.title}</h2>
          <p dir="auto">{note.description}</p>
        </header>
        <p className="gbb-notice">
          {outside
            ? 'From outside. No agent can read this yet.'
            : `Works in ${project} now. Suggested for every project.`}
          {updates ? ' Accepting replaces the text of the note it updates.' : ''}
        </p>
        {old ? (
          <TextDiff before={old.body} after={note.body} />
        ) : (
          <BrainMarkdown text={note.body} outside />
        )}
        <dl className="gbb-facts">
          <Fact name="Kind">{NOTE_KINDS[note.kind]}</Fact>
          <Fact name="Written by">
            {agentName(note.by)}, <When at={note.created} />
          </Fact>
          <Fact name="Project">{project}</Fact>
          {note.evidence ? (
            <Fact name="Evidence">
              <code>{note.evidence}</code>
            </Fact>
          ) : null}
        </dl>
      </div>
      <footer className="gbb-decide">
        {outside ? (
          <button type="button" className="gbb-do" data-main onClick={run('accept')}>
            Accept
          </button>
        ) : null}
        <button
          type="button"
          className="gbb-do"
          data-main={outside ? undefined : ''}
          onClick={run('share')}
        >
          Use in every project
        </button>
        <button type="button" className="gbb-do" onClick={run('decline')}>
          {outside ? 'Decline' : `Keep in ${project}`}
        </button>
      </footer>
    </article>
  )
}
