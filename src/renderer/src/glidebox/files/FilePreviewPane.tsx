import {
  changedLabel,
  fileSize,
  itemCount,
  kindLabel,
  type FileEntry,
  type FileOrder
} from '../../../../shared/glidebox/file-browser'
import { Button } from '@/components/ui/button'
import { runFileCommand, runOnSelection, type FileBrowserTab } from './file-browser-commands'
import { entriesOf, useFolder } from './file-browser-state'
import { FilePreview, Note } from './FilePreview'
import { EntryIcon, FileRow } from './FileRow'

const MAX_ROWS = 200

function FolderContents({
  path,
  order,
  shown
}: {
  path: string
  order: FileOrder & { hidden: boolean }
  shown: boolean
}): React.JSX.Element | null {
  const listing = useFolder(path, shown)
  const entries = entriesOf(listing, order, '')
  if (!listing) {
    return null
  }
  return (
    <div className="gbf-scroll scrollbar-sleek" data-elsewhere data-drop-folder={path}>
      {entries.slice(0, MAX_ROWS).map((entry) => (
        <FileRow
          key={entry.path}
          entry={entry}
          chevron
          cursor={false}
          marked={false}
          cut={false}
          git={null}
          namingIn={null}
        />
      ))}
      {entries.length === 0 || entries.length > MAX_ROWS ? (
        <Note>
          {listing.error ??
            (entries.length === 0
              ? 'This folder is empty.'
              : `The first ${MAX_ROWS} of ${entries.length} items.`)}
        </Note>
      ) : null}
    </div>
  )
}

const details = (entry: FileEntry): string[] => [
  kindLabel(entry),
  entry.directory ? itemCount(entry.items) : fileSize(entry.size),
  `Changed ${changedLabel(entry.changed).replace(/^[TY]/, (letter) => letter.toLowerCase())}`
]

export function FileDetails({ entries }: { entries: readonly FileEntry[] }): React.JSX.Element {
  const facts =
    entries.length === 1
      ? details(entries[0])
      : [`${entries.length} selected`, fileSize(entries.reduce((sum, { size }) => sum + size, 0))]
  return (
    <div className="gbf-details">
      {facts.filter(Boolean).map((fact) => (
        <span key={fact}>{fact}</span>
      ))}
    </div>
  )
}

export function FileButtons({
  tab,
  full
}: {
  tab: FileBrowserTab
  /** Gallery: also offers the whole preview, and says whether it is open. */
  full?: boolean
}): React.JSX.Element {
  return (
    <div className="gbf-buttons">
      <Button size="sm" variant="outline" onClick={() => runFileCommand(tab, 'open')}>
        Open <kbd>↵</kbd>
      </Button>
      {full === undefined ? null : (
        <Button size="sm" variant="outline" onClick={() => runFileCommand(tab, 'preview')}>
          {full ? 'Back to tiles' : 'Full preview'} <kbd>f</kbd>
        </Button>
      )}
      <Button
        size="sm"
        variant="outline"
        onClick={(event) => {
          const { left, top } = event.currentTarget.getBoundingClientRect()
          runOnSelection(tab, 'agent', { x: left, y: top })
        }}
      >
        Refer to agent
      </Button>
    </div>
  )
}

/** The highlighted file, folder or selection, beside or below the list. */
export function FilePreviewPane({
  tab,
  chosen,
  order,
  shown,
  buttons
}: {
  tab: FileBrowserTab
  chosen: readonly FileEntry[]
  order: FileOrder & { hidden: boolean }
  shown: boolean
  buttons: boolean
}): React.JSX.Element {
  const one = chosen.length === 1 && chosen[0].name !== '' ? chosen[0] : undefined
  return (
    <section className="gbf-preview" aria-label="Preview">
      {one ? (
        <>
          <header>
            <EntryIcon entry={one} />
            <b title={one.path}>{one.name}</b>
          </header>
          <div className="gbf-preview-body">
            {one.directory ? (
              <FolderContents path={one.path} order={order} shown={shown} />
            ) : (
              <FilePreview path={one.path} changed={one.changed} />
            )}
          </div>
        </>
      ) : (
        <div className="gbf-preview-body">
          <Note>
            {chosen.length > 1
              ? `${chosen.length} items selected.`
              : 'Highlight a file to preview it.'}
          </Note>
        </div>
      )}
      {one || chosen.length > 1 ? (
        <footer>
          <FileDetails entries={chosen} />
          {buttons ? <FileButtons tab={tab} /> : null}
        </footer>
      ) : null}
    </section>
  )
}
