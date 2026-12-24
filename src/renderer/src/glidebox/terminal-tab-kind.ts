import type { AppState } from '@/store/types'
import { isBrainTabShell } from '../../../shared/glidebox/brain/brain-tab'
import { isFileBrowserShell } from '../../../shared/glidebox/file-browser'
import { isGitTabShell } from '../../../shared/glidebox/git-tab'

export type TerminalTabKind = 'terminal' | 'files' | 'git' | 'brain'

/** File browsers, Git tabs and Brain tabs are terminal tabs underneath; this tells them apart. On its own, without the
 *  store, because Orca's store asks it while it is still being made. */
export function kindOfTerminalTab(
  state: Pick<AppState, 'tabsByWorktree'>,
  worktreeId: string,
  tabId: string
): TerminalTabKind {
  const shell = state.tabsByWorktree[worktreeId]?.find(({ id }) => id === tabId)?.shellOverride
  return isFileBrowserShell(shell)
    ? 'files'
    : isGitTabShell(shell)
      ? 'git'
      : isBrainTabShell(shell)
        ? 'brain'
        : 'terminal'
}
