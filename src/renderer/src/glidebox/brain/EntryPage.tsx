import { useMemo } from 'react'
import { ArrowLeft, X, Ellipsis } from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { linkTargets } from '../../../../shared/glidebox/brain/brain-links'
import type { BrainItem, BrainNote } from '../../../../shared/glidebox/brain/brain-types'
import { openFilesInGlidebox, reportFailure } from '../files/file-browser-tabs'
import {
  choose,
  editNote,
  noteId,
  recordId,
  removeNote,
  removeRecord,
  rootOf,
  shareNote,
  stillTrue,
  useOverview,
  useStats,
  useTab,
  writeNote,
  type Tab
} from './brain-actions'
import { brain, patchBrainTab, useAsk } from './brain-state'
import { BrainMarkdown, type BracketLinks } from './BrainMarkdown'
import {
  agentName,
  Answer,
  count,
  Empty,
  KindIcon,
  kindOf,
  NOTE_KINDS,
  plural,
  Tool,
  useProjectName,
  When
} from './BrainParts'
import { NoteEditor } from './NoteEditor'

/** Beside every list: the chosen entry, or the note being written. */
export function SidePage(): React.JSX.Element | null {
  const tab = useTab()
  const { chosen, draft } = tab.state
  if (draft) {
    return <NoteEditor key={draft.update ?? 'new'} draft={draft} />
  }
  return chosen ? <EntryPage key={chosen} entry={chosen} /> : null
}

/** What `[[names]]` in a text mean; in a note of another project they are names of that project. */
function useBracketLinks(root?: string): BracketLinks {
  const tab = useTab()
  const cwd = root ?? tab.cwd
  const items = useAsk(`items ${cwd}`, () => brain().items(cwd), tab.live).value
  return useMemo(() => {
    const target = linkTargets(items ?? [])
    return {
      find: target,
      open: (ref) => void choose(tab, ref),
      create: (title) => void writeNote(tab, { title, root })
    }
  }, [items, tab, root])
}

function EntryPage({ entry }: { entry: string }): React.JSX.Element {
  const tab = useTab()
  const isNote = kindOf(entry) === 'note'
  return (
    <article className="gbb-page" aria-label="Entry">
      <div className="gbb-page-bar">
        {tab.narrow ? (
          <Tool label="Back to the list (Esc)" onClick={() => void choose(tab, null)}>
            <ArrowLeft />
          </Tool>
        ) : null}
        <span className="gbg-space" />
        {isNote ? <NoteButtons id={noteId(entry)} /> : <FileButton entry={entry} />}
        {tab.narrow ? null : (
          <Tool label="Close (Esc)" onClick={() => void choose(tab, null)}>
            <X />
          </Tool>
        )}
      </div>
      <div className="gbf-scroll scrollbar-sleek gbb-page-body">
        {isNote ? <NoteBody id={noteId(entry)} /> : <FileBody entry={entry} />}
      </div>
    </article>
  )
}

const useNote = (id: string) => {
  const { live } = useTab()
  return useAsk<BrainNote | null>(`note ${id}`, () => brain().note(id), live)
}

function NoteButtons({ id }: { id: string }): React.JSX.Element | null {
  const tab = useTab()
  const note = useNote(id).value
  if (!note) {
    return null
  }
  return (
    <>
      <button
        type="button"
        className="gbb-do"
        onClick={() => void editNote(tab, note).catch(reportFailure)}
      >
        Edit
      </button>
      <button
        type="button"
        className="gbb-do"
        title="Says that this note still holds today"
        onClick={() => void stillTrue(id, tab.cwd)}
      >
        Still true
      </button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Tool label="More">
            <Ellipsis />
          </Tool>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {id.startsWith('global/') || note.status === 'review' ? null : (
            <DropdownMenuItem onSelect={() => void shareNote(tab, note)}>
              Use in every project
            </DropdownMenuItem>
          )}
          <DropdownMenuItem onSelect={() => void brain().reveal(id).catch(reportFailure)}>
            Show file
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            variant="destructive"
            onSelect={() => void removeNote(tab, id, note.title)}
          >
            Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  )
}

function NoteBody({ id }: { id: string }): React.JSX.Element {
  const tab = useTab()
  const asked = useNote(id)
  const links = useBracketLinks(rootOf(id, useOverview().value?.projects))
  const projectName = useProjectName()
  const changed = useAsk(`check ${tab.cwd}`, () => brain().check(tab.cwd), tab.live)
    .value?.filter((problem) => problem.kind === 'evidence-changed' && problem.note === id)
    .map(({ about }) => about)
  return (
    <Answer asked={asked}>
      {(note) =>
        note === null ? (
          <Empty title="This note was deleted">
            <button
              type="button"
              className="gbb-do"
              onClick={() =>
                patchBrainTab(tab.tabId, { view: 'activity', activity: 'changes', chosen: null })
              }
            >
              Its history
            </button>
          </Empty>
        ) : (
          <>
            <Heading title={note.title} line={note.description} />
            {note.status === 'review' ? (
              <p className="gbb-notice">
                From outside. No agent can read this yet.{' '}
                <button
                  type="button"
                  className="gbb-link"
                  onClick={() => patchBrainTab(tab.tabId, { view: 'review' })}
                >
                  Review it
                </button>
              </p>
            ) : null}
            <Outdated files={changed} />
            <BrainMarkdown
              text={note.body}
              links={note.status === 'review' ? null : links}
              outside={note.status === 'review'}
            />
            <dl className="gbb-facts">
              <Fact name="Kind">{NOTE_KINDS[note.kind]}</Fact>
              <Fact name="Read by">
                {id.startsWith('global/')
                  ? 'Agents in every project'
                  : `Agents in ${projectName(id.split('/')[0])}`}
              </Fact>
              <Fact name="Written by">
                {agentName(note.by)}, <When at={note.created} />
              </Fact>
              <Fact name="Last checked">
                <When at={note.checked} />
              </Fact>
              {note.evidence ? (
                <Fact name="Evidence">
                  <code>{note.evidence}</code>
                </Fact>
              ) : null}
              <Used entry={`note:${id}`} />
              <LinkedFrom entry={`note:${id}`} />
            </dl>
          </>
        )
      }
    </Answer>
  )
}

const Outdated = ({ files }: { files?: readonly string[] }): React.JSX.Element | null =>
  files?.length ? (
    <p className="gbb-notice">
      May be outdated. Changed since:{' '}
      {files.map((file) => (
        <code key={file}>{file} </code>
      ))}
    </p>
  ) : null

const usePage = (entry: string) => {
  const { cwd, live } = useTab()
  return useAsk(`read ${cwd} ${entry}`, () => brain().read(cwd, entry), live)
}

function FileButton({ entry }: { entry: string }): React.JSX.Element | null {
  const tab = useTab()
  const page = usePage(entry).value
  return page ? (
    <>
      <button
        type="button"
        className="gbb-do"
        onClick={() => void openFilesInGlidebox(tab.worktreeId, [page.path], tab.tabId)}
      >
        Open file
      </button>
      {page.kind === 'record' ? (
        <button
          type="button"
          className="gbb-do"
          onClick={() => void removeRecord(tab, recordId(entry), page.title)}
        >
          Delete
        </button>
      ) : null}
    </>
  ) : null
}

function FileBody({ entry }: { entry: string }): React.JSX.Element {
  const asked = usePage(entry)
  const links = useBracketLinks()
  return (
    <Answer asked={asked}>
      {(page) => (
        <>
          <Heading title={page.title} line={page.line} />
          <Outdated files={page.changed} />
          <BrainMarkdown text={withoutHeader(page.text)} links={links} />
          <dl className="gbb-facts">
            <Fact name="File">
              <code>{page.path}</code>
            </Fact>
            <Fact name="Size">{plural(page.tokens, 'token')} when an agent opens it</Fact>
            <Used entry={entry} />
            <LinkedFrom entry={entry} />
          </dl>
        </>
      )}
    </Answer>
  )
}

/** The header of a skill or a doc is for programs; its title and line are shown above already. */
const withoutHeader = (text: string): string =>
  text.replace(/^\uFEFF?---\r?\n[\s\S]*?\r?\n---[ \t]*(?:\r?\n|$)/, '')

const Heading = ({ title, line }: { title: string; line: string }): React.JSX.Element => (
  <header>
    <h2 dir="auto">{title}</h2>
    {line ? <p dir="auto">{line}</p> : null}
  </header>
)

export const Fact = ({
  name,
  children
}: {
  name: string
  children: React.ReactNode
}): React.JSX.Element => (
  <div>
    <dt>{name}</dt>
    <dd>{children}</dd>
  </div>
)

function Used({ entry }: { entry: string }): React.JSX.Element {
  const used = useStats().value?.entries.find(({ ref }) => ref === entry)
  return (
    <Fact name="Used">
      {used ? (
        <>
          Opened {used.opened === 1 ? 'once' : `${count(used.opened)} times`}, shown{' '}
          {used.shown === 1 ? 'once' : `${count(used.shown)} times`}, last <When at={used.last} />
        </>
      ) : (
        'Not by an agent in this project yet'
      )}
    </Fact>
  )
}

function LinkedFrom({ entry }: { entry: string }): React.JSX.Element | null {
  const tab = useTab()
  const graph = useAsk(`graph ${tab.cwd}`, () => brain().graph(tab.cwd), tab.live).value
  const [file] = entry.split('#')
  const from = [...new Set(graph?.links.filter(({ to }) => to === file).map((link) => link.from))]
  return from.length === 0 ? null : (
    <Fact name="Linked from">
      <span className="gbb-links">
        {from.map((ref) => (
          <button
            key={ref}
            type="button"
            className="gbb-link"
            onClick={() => void choose(tab, ref)}
          >
            {graph?.nodes.find((node) => node.ref === ref)?.title ?? ref}
          </button>
        ))}
      </span>
    </Fact>
  )
}

/** One entry of a list. */
export function EntryRow({
  item,
  onChoose,
  tab
}: {
  item: BrainItem
  tab: Tab
  onChoose?: () => void
}): React.JSX.Element {
  const on = tab.state.chosen === item.ref
  return (
    <button
      type="button"
      tabIndex={-1}
      role="option"
      aria-selected={on}
      data-ref={item.ref}
      className="gbb-row"
      onClick={() => {
        onChoose?.()
        void choose(tab, item.ref)
      }}
    >
      <KindIcon kind={item.kind} />
      <span className="gbb-names">
        <span dir="auto">{item.title}</span>
        {item.line ? <small dir="auto">{item.line}</small> : null}
      </span>
      <small className="gbb-size" title={`About ${plural(item.tokens, 'token')} when opened`}>
        {plural(item.tokens, 'token')}
      </small>
    </button>
  )
}
