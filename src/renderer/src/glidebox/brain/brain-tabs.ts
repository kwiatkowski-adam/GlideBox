import { Brain } from 'lucide-react'
import { brainTabShell, isBrainTabShell } from '../../../../shared/glidebox/brain/brain-tab'
import type { TabSplitTarget } from '@/store/slices/tabs/tabs-slice-contract'
import { useAppStore } from '@/store/index'
import { openNewTerminalTabInWorkspace } from '@/store/terminals/tabs/creation/terminal-active-workspace-creation'
import { reportFailure } from '../files/file-browser-tabs'
import { brainTab, showSession } from './brain-state'

/** The web client has no Brain to show. */
export const brainIsHere = (): boolean => window.api?.glidebox?.brain !== undefined

/** What an empty split offers, where there is a Brain. */
export const brainLanding = (worktreeId: string, groupId: string) =>
  brainIsHere()
    ? {
        id: 'brain',
        icon: Brain,
        label: 'Brain',
        shortcut: null,
        onSelect: () => openBrainTab(worktreeId, groupId)
      }
    : null

/** A new Brain tab, at what one agent session used when `session` names it. */
export function openBrainTab(
  worktreeId: string,
  groupId: string | undefined,
  options: { session?: string; split?: TabSplitTarget } = {}
): void {
  void openNewTerminalTabInWorkspace(useAppStore.getState, worktreeId, groupId, {
    shell: brainTabShell(options.session),
    split: options.split
  }).catch(reportFailure)
}

/** Shows what a session used, in the workspace's Brain tab when it has one, else beside the chat. */
export function openSessionUses(worktreeId: string, session: string): void {
  const state = useAppStore.getState()
  const open = (state.tabsByWorktree[worktreeId] ?? []).find(
    (tab) => isBrainTabShell(tab.shellOverride) && brainTab(tab.id)
  )
  const tab =
    open &&
    state.unifiedTabsByWorktree[worktreeId]?.find(
      ({ contentType, entityId }) => contentType === 'terminal' && entityId === open.id
    )
  if (tab) {
    showSession(open.id, session)
    state.focusGroup(worktreeId, tab.groupId)
    state.activateTab(tab.id, { worktreeId })
    return
  }
  const groupId = state.activeGroupIdByWorktree[worktreeId]
  openBrainTab(worktreeId, groupId, {
    session,
    split: groupId ? { sourceGroupId: groupId, splitDirection: 'right' } : undefined
  })
}
