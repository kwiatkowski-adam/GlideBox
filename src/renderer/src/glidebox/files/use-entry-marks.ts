import { useMemo } from 'react'
import {
  buildFolderStatusMap,
  buildStatusMap,
  getPathDecoration
} from '../../../../shared/git/status/git-path-decoration'
import type { GitStatusEntry } from '../../../../shared/git/status/git-status-types'
import { isInside, type FileEntry } from '../../../../shared/glidebox/file-browser'
import { workspaceFileRoot } from '@/lib/files/search/workspace-file-root'
import { useAppStoreEntry } from '@/store/use-app-store-keys'
import { useFileListWorktree } from '@/store/workspaces/selection/use-selected-worktree'
import { useGlideboxSetting } from '../glidebox-store'
import type { FileBrowserState } from './file-browser-state'
import { useFileClipboard } from './file-operations'
import type { EntryMarks } from './FileRow'

const NO_CHANGES: GitStatusEntry[] = []

export const useWorkspaceRoot = (worktreeId: string): string | null =>
  workspaceFileRoot(useFileListWorktree(worktreeId))

/** How each entry is drawn: highlighted, marked, cut, changed in git, or being renamed. */
export function useEntryMarks(
  tabId: string,
  worktreeId: string,
  state: FileBrowserState,
  cursor: string | undefined
): (entry: FileEntry) => EntryMarks {
  const root = useWorkspaceRoot(worktreeId)
  const showGit = useGlideboxSetting<boolean>('files.git')
  const changes = useAppStoreEntry('gitStatusByWorktree', worktreeId, (entries) =>
    showGit ? (entries ?? NO_CHANGES) : NO_CHANGES
  )
  const clipboard = useFileClipboard()
  const { marked, naming } = state
  return useMemo(() => {
    const files = buildStatusMap(changes)
    const folders = buildFolderStatusMap(changes)
    const markedPaths = new Set(marked)
    const cutPaths = new Set(clipboard.cut ? clipboard.paths : [])
    return (entry) => ({
      cursor: entry.path === cursor,
      marked: markedPaths.has(entry.path),
      cut: cutPaths.has(entry.path),
      git:
        root && changes.length > 0 && isInside(entry.path, root)
          ? getPathDecoration(entry.directory ? folders : files, entry.path.slice(root.length + 1))
          : null,
      namingIn:
        entry.name === '' || (naming && 'path' in naming && naming.path === entry.path)
          ? tabId
          : null
    })
  }, [changes, marked, clipboard, cursor, root, naming, tabId])
}
