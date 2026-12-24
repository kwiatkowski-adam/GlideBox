import type { BrainProblem } from '../../../../shared/glidebox/brain/brain-types'
import { reportFailure } from '../files/file-browser-tabs'
import { choose, editNote, removeNote, stillTrue, useTab, writeNote } from './brain-actions'
import { brain, useAsk } from './brain-state'
import { Answer, Empty, useTitles, When } from './BrainParts'
import { ReviewSwitch } from './ReviewView'

/** What in the notes may need a person. It changes nothing by itself. */
export function CheckView(): React.JSX.Element {
  const { cwd, live } = useTab()
  const problems = useAsk(`check ${cwd}`, () => brain().check(cwd), live)
  return (
    <div className="gbb-list">
      <ReviewSwitch />
      <Answer asked={problems}>
        {(found) =>
          found.length === 0 ? (
            <Empty title="Nothing in your notes needs attention." />
          ) : (
            <ul className="gbf-scroll scrollbar-sleek gbb-problems" tabIndex={0}>
              {found.map((problem) => (
                <Problem key={`${problem.kind} ${problem.note} ${problem.about}`} {...problem} />
              ))}
            </ul>
          )
        }
      </Answer>
    </div>
  )
}

function Problem({ kind, note, about }: BrainProblem): React.JSX.Element {
  const tab = useTab()
  const title = useTitles()
  const name = title(`note:${note}`)
  const edit = async (): Promise<void> => {
    try {
      const now = await brain().note(note)
      if (now) {
        await editNote(tab, now)
      }
    } catch (error) {
      reportFailure(error)
    }
  }
  const again: [string, () => void][] = [
    ['Still true', () => void stillTrue(note, tab.cwd)],
    ['Edit', () => void edit()],
    ['Delete', () => void removeNote(tab, note, name)]
  ]
  const actions: Record<BrainProblem['kind'], [string, () => void][]> = {
    'broken-link': [
      ['Edit', () => void edit()],
      ['Create note', () => void writeNote(tab, { title: about })]
    ],
    old: again,
    twin: [
      ['Show the other', () => void choose(tab, `note:${about}`)],
      ['Delete this one', () => void removeNote(tab, note, name)]
    ],
    'evidence-gone': [
      ['Edit', () => void edit()],
      ['Delete', () => void removeNote(tab, note, name)]
    ],
    'evidence-changed': again,
    unreadable: [['Show file', () => void brain().reveal(note).catch(reportFailure)]]
  }
  return (
    <li>
      <span className="gbb-names">
        <button
          type="button"
          className="gbb-link"
          dir="auto"
          data-ref={`note:${note}`}
          onClick={() => void choose(tab, `note:${note}`)}
        >
          {name}
        </button>
        <small>
          {kind === 'broken-link' ? (
            <>Links to “{about}”, which does not exist.</>
          ) : kind === 'old' ? (
            <>
              Last checked on <When at={about} />.
            </>
          ) : kind === 'twin' ? (
            <>Very similar to “{title(`note:${about}`)}”.</>
          ) : kind === 'evidence-gone' ? (
            <>Its evidence {about} is gone.</>
          ) : kind === 'evidence-changed' ? (
            <>May be outdated: {about} has changed since the note was last checked.</>
          ) : (
            'This file’s header cannot be read.'
          )}
        </small>
      </span>
      {actions[kind].map(([label, run]) => (
        <button key={label} type="button" className="gbb-do" onClick={run}>
          {label}
        </button>
      ))}
    </li>
  )
}
