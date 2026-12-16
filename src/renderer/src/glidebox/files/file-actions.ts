import { create } from 'zustand'
import { pathsForPrompt } from '../../../../shared/glidebox/file-browser'
import { openAddToChatMenuAt } from '@/components/native-chat/selection-quotes/add-to-chat-point-menu'
import {
  goToInFileBrowser,
  openFileBrowser,
  openFilesInGlidebox,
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

export const FILE_ACTIONS = [
  { id: 'preview', label: 'Preview in GlideBox' },
  { id: 'agent', label: 'Refer to agent' },
  { id: 'finder', label: 'Open in finder' }
] as const
export type FileAction = (typeof FILE_ACTIONS)[number]['id']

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
    if (browserTabId) {
      openFileBrowser(worktreeId, undefined, { path: paths[0] })
    } else {
      showInFileBrowser(worktreeId, paths[0])
    }
  } else if (!directory) {
    void openFilesInGlidebox(worktreeId, paths, browserTabId)
  } else if (browserTabId) {
    goToInFileBrowser(browserTabId, paths[0])
  } else {
    showInFileBrowser(worktreeId, paths[0])
  }
}

/** "Refer to agent" and "Open in finder" for a file link's own action list, which already opens the file. */
export function fileLinkActions(
  worktreeId: string,
  path: string
): { label: string; run: () => void }[] {
  const target = { worktreeId, paths: [path.replace(/(.)\/$/, '$1')], directory: false }
  return (['agent', 'finder'] as const).map((id) => ({
    label: id === 'agent' ? 'Refer to agent' : 'Open in GlideBox Finder',
    run: () => {
      const { left = 0, top = 0 } = document.activeElement?.getBoundingClientRect() ?? {}
      runFileAction(id, target, { x: left, y: top })
    }
  }))
}
