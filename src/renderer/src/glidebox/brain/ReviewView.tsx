import { ArrowLeft } from 'lucide-react'
import type { BrainNote } from '../../../../shared/glidebox/brain/brain-types'
import { decide, useOverview, useTab } from './brain-actions'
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

export function ReviewView(): React.JSX.Element {
  const { live } = useTab()
  const waiting = useAsk('waiting', () => brain().waiting(), live)
  return (
    <div className="gbb-list">
      <ReviewSwitch />
      <Answer asked={waiting}>
        {(notes) =>
          notes.length === 0 ? <Empty title="Nothing waits for you." /> : <Notes notes={notes} />
        }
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

function Notes({ notes }: { notes: BrainNote[] }): React.JSX.Element {
  const { tabId, state, narrow } = useTab()
  const projectName = useProjectName()
  const picked = notes.find(({ id }) => `note:${id}` === state.chosen)
  // With room for both, one is always open.
  const open = picked ?? (narrow ? undefined : notes[0])
  const show = (note: BrainNote | undefined): void =>
    patchBrainTab(tabId, { chosen: note ? `note:${note.id}` : null })
  return (
    <div className="gbb-split">
      {narrow && open ? null : (
        <div
          className="gbb-list gbf-scroll scrollbar-sleek gbb-rows"
          role="listbox"
          tabIndex={0}
          aria-label="Notes that wait for you"
        >
          {notes.map((note) => (
            <button
              key={note.id}
              type="button"
              role="option"
              tabIndex={-1}
              aria-selected={note === open}
              data-ref={`note:${note.id}`}
              className="gbb-row"
              onClick={() => show(note)}
            >
              <span className="gbb-names">
                <span dir="auto">{note.title}</span>
                <small>
                  {note.status === 'review' ? 'From outside' : 'Suggested for every project'} ·{' '}
                  {projectName(note.id.split('/')[0])}
                </small>
              </span>
              <small>
                <When at={note.created} />
              </small>
            </button>
          ))}
        </div>
      )}
      {open ? (
        <Decision
          key={open.id}
          note={open}
          back={narrow ? () => show(undefined) : undefined}
          next={() => {
            const at = notes.indexOf(open)
            show(notes[at + 1] ?? notes[at - 1])
          }}
        />
      ) : null}
    </div>
  )
}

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
      {back ? (
        <div className="gbb-page-bar">
          <Tool label="Back to the list (Esc)" onClick={back}>
            <ArrowLeft />
          </Tool>
        </div>
      ) : null}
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
