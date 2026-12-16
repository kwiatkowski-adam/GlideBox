import { create } from 'zustand'
import { parentFolder, pathsForPrompt } from '../../../../shared/glidebox/file-browser'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../shared/execution-host/execution-host'
import { revealInFileManager } from '@/lib/files/os-open/reveal-in-file-manager'
import { openAddToChatMenuAt } from '@/components/native-chat/selection-quotes/add-to-chat-point-menu'
import {
  goToInFileBrowser,
  openFilesInGlidebox,
  openTerminalAt,
  reportFailure,
  showInFileBrowser
} from './file-browser-tabs'

export type FileTarget = {
  worktreeId: string
  paths: readonly string[]
  directory: boolean
  /** The file browser the files were picked in. */
  browserTabId?: string
}
type Point = { x: number; y: number }

/** The selection window opened from a file browser. */
export const useFileMenu = create<{ menu: (FileTarget & Point) | null }>(() => ({ menu: null }))

export type FileAction = 'preview' | 'agent' | 'finder' | 'terminal' | 'browser'
type ActionRow = { id: FileAction; label: string }

/** Inside a file browser. `finder` is macOS's own. */
export const FILE_ACTIONS: readonly ActionRow[] = [
  { id: 'preview', label: 'Preview in GlideBox' },
  { id: 'agent', label: 'Refer to agent' },
  { id: 'finder', label: 'Reveal in Finder' },
  { id: 'terminal', label: 'Open terminal here' }
]
/** In menus elsewhere, which have their own row for macOS's Finder. */
export const OUTSIDE_FILE_ACTIONS: readonly ActionRow[] = [
  { id: 'preview', label: 'Preview in GlideBox' },
  { id: 'agent', label: 'Refer to agent' },
  { id: 'browser', label: 'Open in GlideBox Finder' }
]

export function runFileAction(action: FileAction, target: FileTarget, at: Point): void {
  const { worktreeId, paths, directory, browserTabId } = target
  if (action === 'agent') {
    // After the menu this was picked in has closed, which would take the agent list with it.
    setTimeout(() =>
      openAddToChatMenuAt({
        worktreeId,
        quote: pathsForPrompt(paths),
        launchSource: 'native_chat',
        onlyAgent: 'claude',
        ...at
      })
    )
  } else if (action === 'finder') {
    // Finder can be asked to highlight one item, so of several it is the first.
    void revealInFileManager(paths[0], LOCAL_EXECUTION_HOST_ID).catch(reportFailure)
  } else if (action === 'terminal') {
    openTerminalAt(worktreeId, directory ? paths[0] : parentFolder(paths[0]), browserTabId)
  } else if (action === 'browser') {
    showInFileBrowser(worktreeId, paths[0])
  } else if (!directory) {
    void openFilesInGlidebox(worktreeId, paths, browserTabId)
  } else if (browserTabId) {
    goToInFileBrowser(browserTabId, paths[0])
  } else {
    showInFileBrowser(worktreeId, paths[0])
  }
}

/** "Refer to agent" and "Open in GlideBox Finder" for a file link's own action list, which already opens the file. */
export function fileLinkActions(
  worktreeId: string,
  path: string
): { label: string; run: () => void }[] {
  const target = { worktreeId, paths: [path.replace(/(.)\/$/, '$1')], directory: false }
  return (['agent', 'browser'] as const).map((id) => ({
    label: id === 'agent' ? 'Refer to agent' : 'Open in GlideBox Finder',
    run: () => {
      const { left = 0, top = 0 } = document.activeElement?.getBoundingClientRect() ?? {}
      runFileAction(id, target, { x: left, y: top })
    }
  }))
}
