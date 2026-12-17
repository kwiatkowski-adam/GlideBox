import { useMemo, type RefObject } from 'react'
import { createMultiSelectDragGhost } from '@/components/right-sidebar/file-explorer/mutations/file-explorer-multi-drag-image'
import {
  createOsFileDropSequence,
  useOsFileDropOwner
} from '@/lib/files/drop/use-os-file-drop-owner'
import {
  getWorkspaceFileDragPaths,
  writeWorkspaceFileDragSource
} from '@/lib/files/drop/workspace-file-drag'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../shared/execution-host/execution-host'
import {
  hasActiveWorkspaceFileDragToken,
  hasValidWorkspaceFileDragToken,
  writeWorkspaceFileDragPaths
} from '@/lib/files/drop/workspace-file-drag-session'
import { glideboxSetting } from '../glidebox-store'
import { moveTo, openEntries, runFileCommand, type FileBrowserTab } from './file-browser-commands'
import { fileBrowser, goTo, patchFileBrowser } from './file-browser-state'
import { shownEntries } from './file-search-results'
import { reportFailure } from './file-browser-tabs'
import type { MenuTarget } from './FileContextMenu'
import { moveFiles } from './file-operations'
import { focusFileList } from './file-list-focus'

const TYPING = 'input, textarea, [contenteditable]'

/** The file under the mouse. `elsewhere`: a place, or a file of another folder that is also on screen. */
function under(target: EventTarget | null): { path: string; elsewhere: boolean } | null {
  const element = target instanceof Element ? target.closest<HTMLElement>('[data-path]') : null
  const path = element?.dataset.path
  return element && path ? { path, elsewhere: element.closest('[data-elsewhere]') !== null } : null
}

const dropFolder = (target: EventTarget | null): HTMLElement | null =>
  target instanceof Element ? target.closest<HTMLElement>('[data-drop-folder]') : null

/** Says what a right click is about, and highlights the file it was on. */
export function menuTarget({ tabId }: FileBrowserTab, target: EventTarget): MenuTarget {
  const found = under(target)
  if (!found) {
    return 'folder'
  }
  if (found.elsewhere) {
    return { place: found.path }
  }
  if (!fileBrowser(tabId)?.marked.includes(found.path)) {
    moveTo(tabId, found.path)
  }
  return 'files'
}

function showDropTarget(root: HTMLElement | null, folder: HTMLElement | null): void {
  for (const other of root?.querySelectorAll('[data-drop-over]') ?? []) {
    if (other !== folder) {
      other.removeAttribute('data-drop-over')
    }
  }
  folder?.setAttribute('data-drop-over', '')
}

/** Clicks, double clicks, dragging and dropping for everything in a file browser. */
export function useFileBrowserMouse(
  tab: FileBrowserTab,
  root: RefObject<HTMLDivElement | null>
): React.HTMLAttributes<HTMLDivElement> & { ref: (element: HTMLElement | null) => void } {
  const { tabId } = tab
  const sequence = useMemo(() => createOsFileDropSequence(), [])
  // Files from Finder or another app are copied in.
  const ref = useOsFileDropOwner(root, {
    consumer: 'main-reader',
    sequence,
    captureDestination: (event) => dropFolder(event.target)?.dataset.dropFolder,
    onDrop: async ({ paths }, { destination }) => {
      const folder = destination ?? fileBrowser(tabId)?.folder
      if (folder && paths.length > 0) {
        await moveFiles(tabId, paths, folder, false)
      }
    }
  })
  const handlers = useMemo<React.HTMLAttributes<HTMLDivElement>>(
    () => ({
      onPointerDown: (event) => {
        const { target } = event
        // Menus and dialogs are drawn elsewhere, but their clicks pass here too.
        if (
          !(target instanceof Element) ||
          !event.currentTarget.contains(target) ||
          target.closest(TYPING) ||
          (target.closest('.gbf-preview-body') && !target.closest('[data-elsewhere]'))
        ) {
          return
        }
        focusFileList(tabId)
        const found = under(target)
        if (event.button !== 0 || event.ctrlKey) {
          return
        }
        if (!found) {
          if (target.closest('.gbf-scroll') && !target.closest('[data-elsewhere]')) {
            patchFileBrowser(tabId, { marked: [], anchor: null })
          }
        } else if (!found.elsewhere) {
          const plain = !event.shiftKey && !event.metaKey
          // Pressing on one of several selected files may be the start of dragging them all.
          if (!plain || !fileBrowser(tabId)?.marked.includes(found.path)) {
            moveTo(tabId, found.path, event.shiftKey ? 'extend' : plain ? undefined : 'toggle')
          }
        }
      },
      // Keeps the keyboard in the list while its buttons are clicked.
      onMouseDown: (event) => {
        const { target, currentTarget } = event
        if (
          target instanceof Element &&
          currentTarget.contains(target) &&
          target.closest('button')
        ) {
          event.preventDefault()
        }
      },
      onClick: (event) => {
        const { target } = event
        // A click in the preview keeps its selected text but leaves the keys to the list, unless it was on
        // something that uses them itself.
        if (
          target instanceof Element &&
          target.closest('.gbf-preview-body') &&
          !target.closest(`${TYPING}, a, button, video, audio, iframe`)
        ) {
          focusFileList(tabId)
        }
        const found = under(target)
        if (!found || event.shiftKey || event.metaKey || event.ctrlKey) {
          return
        }
        if (event.target instanceof Element && event.target.closest(TYPING)) {
          return
        }
        if (found.elsewhere) {
          void goTo(tabId, found.path).catch(reportFailure)
          focusFileList(tabId)
          return
        }
        moveTo(tabId, found.path)
        if (glideboxSetting<string>('files.openWith') === 'single') {
          openEntries(
            tab,
            shownEntries(tabId).filter(({ path }) => path === found.path)
          )
        }
      },
      onDoubleClick: (event) => {
        const found = under(event.target)
        if (
          found &&
          !found.elsewhere &&
          !(event.target instanceof Element && event.target.closest(TYPING)) &&
          glideboxSetting<string>('files.openWith') === 'double'
        ) {
          openEntries(
            tab,
            shownEntries(tabId).filter(({ path }) => path === found.path)
          )
        }
      },
      // The side buttons of a mouse.
      onMouseUp: (event) => {
        if (event.button === 3 || event.button === 4) {
          event.preventDefault()
          runFileCommand(tab, event.button === 3 ? 'back' : 'forward')
        }
      },
      onDragStart: (event) => {
        const found = under(event.target)
        if (!found) {
          return
        }
        const marked = fileBrowser(tabId)?.marked ?? []
        const paths = !found.elsewhere && marked.includes(found.path) ? marked : [found.path]
        writeWorkspaceFileDragPaths(event.dataTransfer, paths, found.path)
        // Terminals, chats and editors only take files whose origin they know.
        writeWorkspaceFileDragSource(event.dataTransfer, {
          executionHostId: LOCAL_EXECUTION_HOST_ID,
          workspaceId: tab.worktreeId
        })
        event.dataTransfer.effectAllowed = 'copyMove'
        if (paths.length > 1) {
          const ghost = createMultiSelectDragGhost(paths, 220)
          document.body.append(ghost)
          event.dataTransfer.setDragImage(ghost, 12, 12)
          setTimeout(() => ghost.remove())
        }
      },
      onDragOver: (event) => {
        const folder = dropFolder(event.target)
        if (!folder || !hasActiveWorkspaceFileDragToken()) {
          return
        }
        event.preventDefault()
        event.stopPropagation()
        event.dataTransfer.dropEffect = event.altKey ? 'copy' : 'move'
        showDropTarget(root.current, folder)
      },
      onDragLeave: (event) => {
        const { relatedTarget } = event
        if (!(relatedTarget instanceof Node && event.currentTarget.contains(relatedTarget))) {
          showDropTarget(root.current, null)
        }
      },
      onDrop: (event) => {
        showDropTarget(root.current, null)
        const folder = dropFolder(event.target)?.dataset.dropFolder
        if (!folder || !hasValidWorkspaceFileDragToken(event.dataTransfer)) {
          return
        }
        event.preventDefault()
        event.stopPropagation()
        const paths = getWorkspaceFileDragPaths(event.dataTransfer)
        // Dropped on itself, as when a drag is given up.
        if (paths.length > 0 && !paths.includes(folder)) {
          void moveFiles(tabId, paths, folder, !event.altKey)
        }
      },
      onDragEnd: () => showDropTarget(root.current, null)
    }),
    [tab, tabId, root]
  )
  return { ...handlers, ref }
}
