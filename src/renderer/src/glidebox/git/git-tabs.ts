import { gitTabShell } from '../../../../shared/glidebox/git-tab'
import type { TabSplitTarget } from '@/store/slices/tabs/tabs-slice-contract'
import { useAppStore } from '@/store/index'
import { openNewTerminalTabInWorkspace } from '@/store/terminals/tabs/creation/terminal-active-workspace-creation'
import { reportFailure } from '../files/file-browser-tabs'
import { kindOfTerminalTab, type TerminalTabKind } from '../terminal-tab-kind'

export const terminalTabKind = (worktreeId: string, tabId: string): TerminalTabKind =>
  kindOfTerminalTab(useAppStore.getState(), worktreeId, tabId)

/** A new Git tab: all repos, or the one in `repo`. */
export function openGitTab(
  worktreeId: string,
  groupId: string | undefined,
  options: { repo?: string; split?: TabSplitTarget } = {}
): void {
  void openNewTerminalTabInWorkspace(useAppStore.getState, worktreeId, groupId, {
    shell: gitTabShell(options.repo),
    split: options.split
  }).catch(reportFailure)
}
