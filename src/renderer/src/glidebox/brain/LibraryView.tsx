import { useEffect, useMemo, useState } from 'react'
import { VirtualizedList } from '@/components/ui/virtualized-list'
import type { BrainItem } from '../../../../shared/glidebox/brain/brain-types'
import { useItems, useOverview, useTab, writeNote } from './brain-actions'
import { brain, patchBrainTab, useAsk, type BrainTabState } from './brain-state'
import { Answer, count, Empty, KIND_NAMES, KINDS, kindsIn, rove, Waiting } from './BrainParts'
import { EntryRow } from './EntryPage'

const ROW = 46
const SETTLE_MS = 150

/** The words once typing pauses. */
export function useSettled(text: string): string {
  const [settled, setSettled] = useState(text)
  useEffect(() => {
    const timer = setTimeout(() => setSettled(text), SETTLE_MS)
    return () => clearTimeout(timer)
  }, [text])
  return settled.trim()
}

/** Notes first, then by title; each doc is followed by its sections. */
function inOrder(items: readonly BrainItem[]): BrainItem[] {
  const file = ({ ref, title, kind }: BrainItem): string =>
    kind === 'doc' ? ref.split('#')[0] : title
  const place = new Map(items.map((item, i) => [item, i]))
  return items.toSorted(
    (a, b) =>
      KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind) ||
      file(a).localeCompare(file(b)) ||
      // Sections stay as they are in the file.
      (place.get(a) ?? 0) - (place.get(b) ?? 0)
  )
}

export function LibraryView(): React.JSX.Element {
  const tab = useTab()
  const { cwd, live, state } = tab
  const query = useSettled(state.query)
  const items = useItems()
  const found = useAsk(
    query ? `search ${cwd} ${query}` : null,
    () => brain().search(cwd, query),
    live
  )
  const all = useMemo(() => inOrder(items.value ?? []), [items.value])
  return (
    <div className="gbb-list">
      <Filters shown={state.kind} found={query ? found.value : undefined} />
      <Answer asked={query ? found : items}>
        {(answer) => (
          <Rows
            // A search keeps the order agents get.
            rows={(query ? answer : all).filter(
              ({ kind }) => state.kind === 'all' || kind === state.kind
            )}
            query={query}
          />
        )}
      </Answer>
    </div>
  )
}

const ofKind = (items: readonly BrainItem[], kind: BrainItem['kind']): number =>
  items.filter((item) => item.kind === kind).length

function Filters({
  shown,
  found
}: {
  shown: BrainTabState['kind']
  /** What a search found; the numbers are about that then. */
  found?: BrainItem[]
}): React.JSX.Element {
  const { tabId } = useTab()
  const everything = useOverview().value?.items
  const items = found
    ? {
        note: ofKind(found, 'note'),
        skill: ofKind(found, 'skill'),
        memory: ofKind(found, 'memory'),
        doc: ofKind(found, 'doc'),
        record: ofKind(found, 'record')
      }
    : everything
  const all = items && KINDS.reduce((sum, kind) => sum + items[kind], 0)
  return (
    <div className="gbb-filters" role="radiogroup" aria-label="Kind" onKeyDown={rove}>
      {(['all', ...kindsIn(everything)] as const).map((kind) => (
        <button
          key={kind}
          type="button"
          role="radio"
          aria-checked={shown === kind}
          tabIndex={shown === kind ? 0 : -1}
          onClick={() => patchBrainTab(tabId, { kind })}
        >
          {kind === 'all' ? 'All' : KIND_NAMES[kind]}
          {items ? <b>{count((kind === 'all' ? all : items[kind]) ?? 0)}</b> : null}
        </button>
      ))}
    </div>
  )
}

function Rows({ rows, query }: { rows: BrainItem[]; query: string }): React.JSX.Element {
  const tab = useTab()
  const { state } = tab
  const [scroller, setScroller] = useState<HTMLDivElement | null>(null)
  const notes = useOverview().value?.items.note
  const none = !query && notes === 0 && (state.kind === 'all' || state.kind === 'note')
  return (
    <div
      ref={setScroller}
      className="gbf-scroll scrollbar-sleek gbb-rows"
      role="listbox"
      tabIndex={0}
      aria-label="Entries"
    >
      {none ? (
        <Empty title="No notes yet">
          <p>Agents save what they learn here, and you can write one yourself.</p>
          <button type="button" className="gbb-do" onClick={() => void writeNote(tab)}>
            New note
          </button>
        </Empty>
      ) : rows.length === 0 ? (
        query ? (
          <Empty title="Nothing matches">
            <button
              type="button"
              className="gbb-do"
              onClick={() => void writeNote(tab, { title: query.slice(0, 120) })}
            >
              Create note “{query.slice(0, 40)}”
            </button>
          </Empty>
        ) : tab.live ? (
          <Empty
            title={
              state.kind === 'all'
                ? 'Nothing here yet'
                : `No ${KIND_NAMES[state.kind].toLowerCase()} here`
            }
          />
        ) : (
          <Waiting />
        )
      ) : null}
      <VirtualizedList
        rows={rows}
        getRowKey={(item) => item.ref}
        renderRow={(item) => <EntryRow key={item.ref} item={item} tab={tab} />}
        scrollElement={scroller}
        estimateRowHeightPx={ROW}
        activeRowKey={state.chosen ?? undefined}
        revealActiveRowOnKeyChangeOnly
      />
    </div>
  )
}
