import {
  neighborSplit,
  SPLIT_DIRECTIONS,
  type SplitDirection
} from '../../../shared/glidebox/split-layout'
import type { GlideboxTabType } from '../../../shared/glidebox/glidebox-options'
import type { Tab } from '../../../shared/workspace-layout/tab-groups/tab-types'
import type { AppState } from '@/store/types'
import { glideboxSetting, useGlideboxStore } from './glidebox-store'
import { kindOfTerminalTab } from './terminal-tab-kind'

const CONTENT: Record<GlideboxTabType, readonly Tab['contentType'][]> = {
  terminal: ['terminal'],
  browser: ['browser'],
  markdown: ['editor'],
  file: ['editor', 'diff'],
  files: ['terminal'],
  git: ['terminal'],
  brain: ['terminal'],
  simulator: ['simulator']
}

/** The split a user's "where it opens" setting names for a new tab, made if it isn't there yet.
 *  `sourceGroupId` comes back when the setting keeps it there. */
export function placeNewTab(
  state: AppState,
  type: GlideboxTabType,
  worktreeId: string,
  sourceGroupId: string
): string {
  const place = glideboxSetting<string>(`open.${type}`)
  // File browsers, Git tabs and Brain tabs are terminal tabs underneath, but never count as one here.
  const wanted = type === 'files' || type === 'git' || type === 'brain' ? type : 'terminal'
  const tabs = (state.unifiedTabsByWorktree[worktreeId] ?? []).filter(
    (tab) =>
      tab.contentType !== 'terminal' ||
      kindOfTerminalTab(state, worktreeId, tab.entityId) === wanted
  )
  const groups = state.groupsByWorktree[worktreeId] ?? []
  const shows = (groupId: string): boolean => {
    const activeId = groups.find((group) => group.id === groupId)?.activeTabId
    const active = tabs.find((tab) => tab.id === activeId)
    return active !== undefined && CONTENT[type].includes(active.contentType)
  }
  // A split already showing this type keeps its own, so the second file never opens a third split.
  if (place === 'same' || shows(sourceGroupId)) {
    return sourceGroupId
  }
  if (place === 'last') {
    const latest = tabs
      .filter((tab) => CONTENT[type].includes(tab.contentType))
      .toSorted((a, b) => b.createdAt - a.createdAt)[0]
    return latest?.groupId ?? sourceGroupId
  }
  const direction = SPLIT_DIRECTIONS.find((candidate) => candidate === place)
  const layout = state.layoutByWorktree[worktreeId]
  if (!direction) {
    return sourceGroupId
  }
  return (
    (layout && neighborSplit(layout, sourceGroupId, direction)) ??
    state.createEmptySplitGroup(worktreeId, sourceGroupId, direction) ??
    sourceGroupId
  )
}

/** As placeNewTab, but null while the user has not chosen a place, which leaves Orca's own rules. */
export function placeOpenedFile(
  state: AppState,
  worktreeId: string,
  filePath: string
): string | undefined {
  if (useGlideboxStore.getState().config.options['open.file'] === undefined) {
    return undefined
  }
  const open = state.openFiles.some(
    (file) => file.worktreeId === worktreeId && file.filePath === filePath
  )
  const groupId = state.activeGroupIdByWorktree[worktreeId]
  return open || !groupId ? undefined : placeNewTab(state, 'file', worktreeId, groupId)
}

/** Which side links, previews and reviews open to when they need a new split. */
export const sideForPreviews = (): SplitDirection => glideboxSetting<SplitDirection>('open.side')
