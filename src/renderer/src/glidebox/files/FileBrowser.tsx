import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ContextMenu, ContextMenuTrigger } from '@/components/ui/context-menu'
import { useConfirmationDialog } from '@/components/dismiss/confirmation/confirmation-dialog-context'
import { useAppStoreEntry } from '@/store/use-app-store-keys'
import { useAppStore } from '@/store/index'
import {
  fileName,
  isFileBrowserShell,
  joinPath,
  type FileEntry,
  type FilePlace,
  type FileView
} from '../../../../shared/glidebox/file-browser'
import { useGlideboxSetting } from '../glidebox-store'
import { DragLine } from './DragLine'
import { runFileCommand, type FileBrowserTab } from './file-browser-commands'
import { commandFor } from './file-browser-keys'
import {
  highlighted,
  startFileBrowser,
  useFileBrowsers,
  useFolder,
  useOrder,
  type FileBrowserState
} from './file-browser-state'
import { useShownEntries } from './file-search-results'
import { reportFailure } from './file-browser-tabs'
import { focusFileList, focusNewFileList } from './file-list-focus'
import { FileContextMenu, type MenuTarget } from './FileContextMenu'
import { FileKeyBar, FileKeysDialog } from './FileKeys'
import { FilePlaces } from './FilePlaces'
import { FileButtons, FileDetails, FilePreviewPane } from './FilePreviewPane'
import { EntryIcon } from './FileRow'
import { FileToolbar } from './FileToolbar'
import { ColumnsView, GalleryView, ListView, type ViewProps } from './FileViews'
import { useEntryMarks, useWorkspaceRoot } from './use-entry-marks'
import { menuTarget, useFileBrowserMouse } from './use-file-browser-mouse'
import './file-browser.css'

// Below this width a list and a preview side by side are both too narrow to read.
const SIDE_BY_SIDE = 720
/** The width from which each view has room for places. */
const PLACES_FROM: Record<FileView, number> = { list: 760, gallery: 1000, columns: 1200 }
const ROOM_FOR_PREVIEW = 320

type Props = { tabId: string; worktreeId: string; isVisible: boolean }

/** A terminal tab that is really a file browser shows that instead of a terminal. */
export function FileBrowserOr({ children, ...props }: Props & { children: React.ReactNode }) {
  const shell = useAppStoreEntry(
    'tabsByWorktree',
    props.worktreeId,
    (tabs) => tabs?.find((tab) => tab.id === props.tabId)?.shellOverride
  )
  return shell && isFileBrowserShell(shell) ? (
    <FileBrowser {...props} shell={shell} />
  ) : (
    <>{children}</>
  )
}

function FileBrowser({ shell, ...props }: Props & { shell: string }): React.JSX.Element {
  const { tabId, worktreeId } = props
  const state = useFileBrowsers((all) => all[tabId])
  const workspace = useWorkspaceRoot(worktreeId) ?? ''
  useEffect(() => {
    void startFileBrowser(tabId, shell, workspace).catch(reportFailure)
  }, [tabId, shell, workspace])
  const folder = state?.folder
  useEffect(() => {
    if (folder) {
      useAppStore.getState().updateTabTitle(tabId, folder === '/' ? '/' : fileName(folder))
    }
  }, [tabId, folder])
  return state ? <Browser {...props} state={state} /> : <div className="gbf" />
}

/** The macOS places; they hardly ever change, so each browser asks once per visit to a folder. */
function usePlaces(folder: string): FilePlace[] {
  const [places, setPlaces] = useState<FilePlace[]>([])
  useEffect(() => {
    let current = true
    void window.api.glidebox?.files
      .places()
      .then((found) => current && setPlaces(found))
      .catch(() => {})
    return () => {
      current = false
    }
  }, [folder])
  return places
}

function Browser({
  tabId,
  worktreeId,
  isVisible: shown,
  state
}: Props & { state: FileBrowserState }): React.JSX.Element {
  const confirm = useConfirmationDialog()
  const tab = useMemo<FileBrowserTab>(
    () => ({ tabId, worktreeId, confirm }),
    [tabId, worktreeId, confirm]
  )
  const { folder, query, naming } = state
  const standardView = useGlideboxSetting<FileView>('files.view')
  const view = state.view ?? standardView
  const order = useOrder(state)
  const placement = useGlideboxSetting<string>('files.preview')
  const showPlaces = useGlideboxSetting<boolean>('files.places')
  const keyBar = useGlideboxSetting<string>('files.keyBar')
  const parents = Number(useGlideboxSetting<string>('files.parents'))
  const columnWidth = useGlideboxSetting<number>('files.columnWidth')
  const places = usePlaces(folder)
  const listing = useFolder(folder, shown)

  const root = useRef<HTMLDivElement | null>(null)
  const [width, setWidth] = useState(0)
  useLayoutEffect(() => {
    const element = root.current
    if (!element) {
      return
    }
    const observer = new ResizeObserver(([entry]) => {
      // A hidden tab measures zero, which says nothing about its shape.
      if (entry.contentRect.width > 0) {
        setWidth(entry.contentRect.width)
      }
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  const { entries, searching } = useShownEntries(tabId, state, listing, order)
  const cursorEntry = highlighted(entries, state.cursor)
  // Something new is typed into a row of its own, at the top of its kind.
  const draft = useMemo<FileEntry | null>(
    () =>
      naming && 'directory' in naming
        ? {
            name: '',
            path: joinPath(folder, ''),
            directory: naming.directory,
            link: false,
            size: 0,
            changed: 0
          }
        : null,
    [naming, folder]
  )
  const rows = useMemo(() => {
    if (!draft) {
      return entries
    }
    const at =
      draft.directory || !order.foldersFirst ? 0 : entries.findIndex((entry) => !entry.directory)
    const place = at === -1 ? entries.length : at
    return [...entries.slice(0, place), draft, ...entries.slice(place)]
  }, [draft, entries, order.foldersFirst])
  const cursor = draft?.path ?? cursorEntry?.path
  const marks = useEntryMarks(tabId, worktreeId, state, cursor)
  const names = new Set(state.marked)
  const marked = entries.filter(({ path }) => names.has(path))
  const chosen = marked.length > 0 ? marked : cursorEntry ? [cursorEntry] : []

  const note = !listing
    ? null
    : (listing.error ??
      (rows.length > 0
        ? null
        : query
          ? searching
            ? 'Searching…'
            : `Nothing here matches "${query}".`
          : listing.entries.length > 0
            ? 'Only hidden files here. Press . to show them.'
            : 'This folder is empty.'))

  const gallery = view === 'gallery'
  const narrow = width > 0 && width < SIDE_BY_SIDE
  const withPreview = !gallery && placement !== 'off'
  const beside = placement === 'right' || (placement === 'auto' && !narrow)
  const withPlaces = showPlaces && width >= PLACES_FROM[view]
  const room = Math.floor(
    (width - columnWidth - (withPreview && beside ? ROOM_FOR_PREVIEW : 0)) / columnWidth
  )
  useEffect(() => focusNewFileList(tabId), [tabId])
  const [menu, setMenu] = useState<MenuTarget>('folder')
  const mouse = useFileBrowserMouse(tab, root)

  const viewProps: ViewProps = {
    tabId,
    folder,
    entries: rows,
    cursor,
    marks,
    order,
    shown,
    note
  }
  const preview = (
    <FilePreviewPane
      tab={tab}
      chosen={chosen}
      order={order}
      shown={shown}
      buttons={view === 'list' && beside}
    />
  )
  return (
    <div
      className="gbf"
      data-glidebox-file-browser={tabId}
      // A click on anything that cannot hold the keyboard itself ends here, and the list takes it.
      tabIndex={-1}
      onFocus={(event) => {
        if (event.target === event.currentTarget) {
          focusFileList(tabId)
        }
      }}
      data-view={view}
      data-narrow={narrow ? '' : undefined}
      {...mouse}
      onKeyDown={(event) => {
        const { target } = event
        if (
          !(target instanceof HTMLElement) ||
          // Menus and dialogs are drawn elsewhere, but their keys pass here too.
          !event.currentTarget.contains(target) ||
          target.closest('input, textarea, [contenteditable], .gbf-preview-body') ||
          (target.closest('button, [role="slider"]') && event.key !== 'Escape')
        ) {
          return
        }
        const found = commandFor(event, view)
        // Text selected in the preview is what Cmd+C means then.
        if (found?.command === 'copy' && window.getSelection()?.toString()) {
          return
        }
        if (found) {
          event.preventDefault()
          event.stopPropagation()
          runFileCommand(tab, found.command, found.extend)
        }
      }}
    >
      <FileToolbar
        tab={tab}
        state={state}
        view={view}
        order={order}
        home={places.find(({ kind }) => kind === 'home')?.path ?? ''}
        narrow={narrow}
      />
      <div className="gbf-body" data-below={beside ? undefined : ''}>
        <ContextMenu>
          <ContextMenuTrigger asChild>
            <div
              className="gbf-browse"
              onContextMenuCapture={(event) => {
                if (event.target instanceof Node && event.currentTarget.contains(event.target)) {
                  setMenu(menuTarget(tab, event.target))
                }
              }}
            >
              {withPlaces ? (
                <FilePlaces worktreeId={worktreeId} folder={folder} places={places} />
              ) : null}
              <div
                className="gbf-main"
                role="listbox"
                tabIndex={0}
                aria-label={`Files in ${fileName(folder)}`}
                aria-multiselectable
                data-glidebox-file-list={tabId}
                data-drop-folder={folder}
              >
                {gallery && state.full && cursorEntry ? (
                  preview
                ) : gallery ? (
                  <GalleryView key={folder} {...viewProps} />
                ) : view === 'columns' ? (
                  <ColumnsView
                    {...viewProps}
                    parents={narrow ? 0 : Math.max(0, Math.min(parents, room))}
                  />
                ) : (
                  <ListView key={folder} {...viewProps} />
                )}
              </div>
            </div>
          </ContextMenuTrigger>
          <FileContextMenu tab={tab} target={menu} />
        </ContextMenu>
        {withPreview ? (
          <>
            {view === 'columns' && beside ? null : (
              <DragLine
                option="files.previewSize"
                label="Resize preview"
                horizontal={!beside}
                measure={(at, line) => {
                  const body = line.parentElement?.getBoundingClientRect()
                  return !body
                    ? 0
                    : 100 *
                        (beside
                          ? (body.right - at.clientX) / body.width
                          : (body.bottom - at.clientY) / body.height)
                }}
              />
            )}
            {preview}
          </>
        ) : null}
      </div>
      {gallery && chosen.length > 0 ? (
        <div className="gbf-dock">
          {chosen.length === 1 ? <EntryIcon entry={chosen[0]} /> : null}
          <div>
            {chosen.length === 1 ? <b>{chosen[0].name}</b> : null}
            {narrow && chosen.length === 1 ? null : <FileDetails entries={chosen} />}
          </div>
          <FileButtons tab={tab} full={narrow ? undefined : state.full} />
        </div>
      ) : null}
      {keyBar === 'always' || (keyBar === 'columns' && view === 'columns') || state.selecting ? (
        <FileKeyBar
          state={state}
          position={entries.findIndex(({ path }) => path === cursorEntry?.path) + 1}
          total={entries.length}
          gallery={gallery}
          narrow={narrow}
        />
      ) : null}
      {state.dialog === 'keys' ? <FileKeysDialog tabId={tabId} /> : null}
    </div>
  )
}
