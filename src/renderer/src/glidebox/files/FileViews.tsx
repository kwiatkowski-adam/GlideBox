import { useCallback, useEffect, useLayoutEffect, useMemo, useState } from 'react'
import { ArrowDown, ArrowUp } from 'lucide-react'
import { VirtualizedList } from '@/components/ui/virtualized-list'
import {
  isInside,
  itemCount,
  parentFolder,
  type FileEntry,
  type FileOrder,
  type FileSort
} from '../../../../shared/glidebox/file-browser'
import { useGlideboxSetting } from '../glidebox-store'
import { DragLine } from './DragLine'
import { gridColumns } from './file-browser-commands'
import { entriesOf, patchFileBrowser, useFolder } from './file-browser-state'
import { FileThumbnail } from './FileThumbnail'
import { EntryIcon, entryAttributes, EntryName, FileRow, type EntryMarks } from './FileRow'

export type ViewProps = {
  tabId: string
  folder: string
  entries: FileEntry[]
  cursor: string | undefined
  marks: (entry: FileEntry) => EntryMarks
  order: FileOrder & { hidden: boolean }
  shown: boolean
  /** Instead of rows: an empty folder, no match, or why it cannot be read. */
  note: string | null
}

const pathOf = (entry: FileEntry): string => entry.path
const NO_MARKS: EntryMarks = {
  cursor: false,
  marked: false,
  cut: false,
  git: null,
  namingIn: null
}

/** Keeps the highlight in view; a long list does it itself, also for rows that are not drawn yet. */
function useFollowCursor(scroller: HTMLElement | null, cursor: string | undefined): void {
  useLayoutEffect(() => {
    scroller
      ?.querySelector('[data-cursor], [data-trail]')
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [scroller, cursor])
}

function Rows({
  entries,
  cursor,
  renderRow
}: {
  entries: FileEntry[]
  cursor: string | undefined
  renderRow: (entry: FileEntry) => React.ReactNode
}): React.JSX.Element {
  const [scroller, setScroller] = useState<HTMLDivElement | null>(null)
  const rowHeight = useGlideboxSetting<number>('files.rowHeight')
  useFollowCursor(scroller, cursor)
  return (
    <div ref={setScroller} className="gbf-scroll scrollbar-sleek">
      <VirtualizedList
        rows={entries}
        getRowKey={pathOf}
        renderRow={renderRow}
        scrollElement={scroller}
        estimateRowHeightPx={rowHeight}
        fixedRowHeight
        minimumRows={120}
        activeRowKey={cursor}
        revealActiveRowOnKeyChangeOnly
      />
    </div>
  )
}

const Note = ({ children }: { children: React.ReactNode }): React.JSX.Element => (
  <p className="gbf-note">{children}</p>
)

const HEADINGS: readonly { sort: FileSort; label: string }[] = [
  { sort: 'name', label: 'Name' },
  { sort: 'kind', label: 'Kind' },
  { sort: 'changed', label: 'Changed' },
  { sort: 'size', label: 'Size' }
]

export function ListView({
  tabId,
  entries,
  cursor,
  marks,
  order,
  note
}: ViewProps): React.JSX.Element {
  const changed = useGlideboxSetting<boolean>('files.changed')
  const size = useGlideboxSetting<boolean>('files.size')
  const kind = useGlideboxSetting<boolean>('files.kind')
  const columns = useMemo(() => ({ changed, size, kind }), [changed, size, kind])
  const renderRow = useCallback(
    (entry: FileEntry) => (
      <FileRow key={entry.path} entry={entry} columns={columns} {...marks(entry)} />
    ),
    [columns, marks]
  )
  const Arrow = order.reverse ? ArrowDown : ArrowUp
  return (
    <div className="gbf-list">
      <div className="gbf-head">
        {HEADINGS.filter(({ sort }) => sort === 'name' || columns[sort]).map(({ sort, label }) => (
          <button
            key={sort}
            type="button"
            tabIndex={-1}
            className={sort === 'name' ? 'gbf-name' : `gbf-cell gbf-${sort}`}
            aria-label={`Sort by ${label.toLowerCase()}`}
            onClick={() =>
              patchFileBrowser(tabId, {
                sort,
                reverse: order.sort === sort ? !order.reverse : false
              })
            }
          >
            {label}
            {order.sort === sort ? <Arrow aria-hidden /> : null}
          </button>
        ))}
      </div>
      {note ? <Note>{note}</Note> : null}
      <Rows entries={entries} cursor={cursor} renderRow={renderRow} />
    </div>
  )
}

const columnWidth = (at: PointerEvent, line: HTMLElement): number =>
  at.clientX - (line.parentElement?.getBoundingClientRect().left ?? 0)

/** A folder above the current one. */
function ParentColumn({
  folder,
  into,
  order,
  shown
}: {
  folder: string
  into: string
  order: ViewProps['order']
  shown: boolean
}): React.JSX.Element {
  const listing = useFolder(folder, shown)
  const entries = entriesOf(listing, order, '')
  const trail = entries.find((entry) => entry.directory && isInside(into, entry.path))?.path
  const renderRow = useCallback(
    (entry: FileEntry) => (
      <FileRow key={entry.path} entry={entry} chevron trail={entry.path === trail} {...NO_MARKS} />
    ),
    [trail]
  )
  return (
    <div className="gbf-column" data-elsewhere data-drop-folder={folder}>
      <Rows entries={entries} cursor={trail} renderRow={renderRow} />
      <DragLine option="files.columnWidth" label="Resize columns" measure={columnWidth} />
    </div>
  )
}

export function ColumnsView({
  folder,
  entries,
  cursor,
  marks,
  order,
  shown,
  note,
  parents
}: ViewProps & { parents: number }): React.JSX.Element {
  const above: string[] = []
  for (let at = folder; above.length < parents && at !== '/';) {
    at = parentFolder(at)
    above.unshift(at)
  }
  const renderRow = useCallback(
    (entry: FileEntry) => <FileRow key={entry.path} entry={entry} chevron {...marks(entry)} />,
    [marks]
  )
  return (
    <>
      {above.map((parent) => (
        <ParentColumn key={parent} folder={parent} into={folder} order={order} shown={shown} />
      ))}
      <div className="gbf-column gbf-current">
        {note ? <Note>{note}</Note> : null}
        <Rows entries={entries} cursor={cursor} renderRow={renderRow} />
        <DragLine option="files.columnWidth" label="Resize columns" measure={columnWidth} />
      </div>
    </>
  )
}

type TileRow = { key: string; folders: boolean; entries: FileEntry[] }
const rowKey = (row: TileRow): string => row.key
const PADDING = 16
const CAPTION = 36

function inRows(entries: readonly FileEntry[], columns: number, folders: boolean): TileRow[] {
  const rows: TileRow[] = []
  for (let i = 0; i < entries.length; i += columns) {
    rows.push({ key: entries[i].path, folders, entries: entries.slice(i, i + columns) })
  }
  return rows
}

export function GalleryView({
  tabId,
  entries,
  cursor,
  marks,
  order,
  note
}: ViewProps): React.JSX.Element {
  const [scroller, setScroller] = useState<HTMLDivElement | null>(null)
  const [width, setWidth] = useState(0)
  const tile = useGlideboxSetting<number>('files.tileSize')
  const gap = useGlideboxSetting<number>('files.tileGap')
  const shape = useGlideboxSetting<string>('files.tileShape')
  const fit = useGlideboxSetting<string>('files.tileFit')
  useFollowCursor(scroller, cursor)
  useLayoutEffect(() => {
    if (!scroller) {
      return
    }
    const observer = new ResizeObserver(([entry]) => {
      if (entry.contentRect.width > 0) {
        setWidth(entry.contentRect.width)
      }
    })
    observer.observe(scroller)
    return () => observer.disconnect()
  }, [scroller])
  // Two small tiles say more than one big one in a narrow split.
  const columns = Math.max(width >= 300 ? 2 : 1, Math.floor((width + gap) / (tile + gap)))
  useEffect(() => {
    gridColumns.set(tabId, columns)
    return () => void gridColumns.delete(tabId)
  }, [tabId, columns])
  const rows = useMemo(() => {
    const folders = order.foldersFirst ? entries.filter(({ directory }) => directory) : []
    return [
      ...inRows(folders, columns, true),
      ...inRows(entries.slice(folders.length), columns, false)
    ]
  }, [entries, columns, order.foldersFirst])
  const [across, down] = shape.split('/').map(Number)
  const tileHeight = ((width / columns) * (down || 9)) / (across || 16) + CAPTION
  const renderRow = useCallback(
    (row: TileRow) => (
      <div
        key={row.key}
        className={row.folders ? 'gbf-tiles gbf-folder-row' : 'gbf-tiles'}
        style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
      >
        {row.entries.map((entry) =>
          row.folders ? (
            <div key={entry.path} className="gbf-chip" {...entryAttributes(entry, marks(entry))}>
              <EntryIcon entry={entry} />
              <EntryName entry={entry} marks={marks(entry)} />
              <span className="gbf-count">{itemCount(entry.items)}</span>
            </div>
          ) : (
            <div key={entry.path} className="gbf-tile" {...entryAttributes(entry, marks(entry))}>
              <div className="gbf-thumbnail" style={{ aspectRatio: shape }} data-fit={fit}>
                {entry.directory || entry.name === '' ? (
                  <EntryIcon entry={entry} />
                ) : (
                  <FileThumbnail entry={entry} />
                )}
              </div>
              <div className="gbf-caption">
                <EntryName entry={entry} marks={marks(entry)} />
              </div>
            </div>
          )
        )}
      </div>
    ),
    [columns, marks, shape, fit]
  )
  const active = rows.find((row) => row.entries.some(({ path }) => path === cursor))?.key
  return (
    <div
      ref={setScroller}
      className="gbf-scroll gbf-gallery scrollbar-sleek"
      style={{ paddingInline: PADDING }}
    >
      {note ? <Note>{note}</Note> : null}
      {width > 0 ? (
        <VirtualizedList
          rows={rows}
          getRowKey={rowKey}
          renderRow={renderRow}
          scrollElement={scroller}
          estimateRowHeightPx={tileHeight}
          minimumRows={12}
          activeRowKey={active}
          revealActiveRowOnKeyChangeOnly
        />
      ) : null}
    </div>
  )
}
