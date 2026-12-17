import { gitTabShell, isGitTabShell } from '../../../../shared/glidebox/git-tab'
import type { TabSplitTarget } from '@/store/slices/tabs/tabs-slice-contract'
import { useAppStore } from '@/store/index'
import { openNewTerminalTabInWorkspace } from '@/store/terminals/tabs/creation/terminal-active-workspace-creation'
import { isFileBrowserTab, reportFailure } from '../files/file-browser-tabs'

/** File browsers and Git tabs are terminal tabs underneath; this tells the three apart. */
export function terminalTabKind(worktreeId: string, tabId: string): 'terminal' | 'files' | 'git' {
  if (isFileBrowserTab(worktreeId, tabId)) {
    return 'files'
  }
  const tab = useAppStore.getState().tabsByWorktree[worktreeId]?.find(({ id }) => id === tabId)
  return isGitTabShell(tab?.shellOverride) ? 'git' : 'terminal'
}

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
