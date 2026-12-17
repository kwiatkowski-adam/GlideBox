import { toast } from 'sonner'
import type { ConfirmationDialogContextValue } from '@/components/dismiss/confirmation/confirmation-dialog-context'
import { openAddToChatMenuAt } from '@/components/native-chat/selection-quotes/add-to-chat-point-menu'
import { openGitGraph } from '@/lib/source-control/graph/git-graph-tab'
import { useAppStore } from '@/store/index'
import { selectWorktreesByRepo } from '@/store/workspaces/catalog/workspace-record-fields'
import { fileName } from '../../../../shared/glidebox/file-browser'
import { readFolders } from '../../../../shared/glidebox/git-needs'
import { saveSetting } from '../files/file-browser-commands'
import { reportFailure } from '../files/file-browser-tabs'
import { glideboxSetting } from '../glidebox-store'
import { placeNewTab } from '../open-placement'
import { loadRepos } from './git-state'

export type GitTab = {
  tabId: string
  worktreeId: string
  confirm: ConfirmationDialogContextValue
}

export async function cloneRepo(slug: string): Promise<void> {
  const parent = await window.api.repos.pickFolder()
  if (!parent) {
    return
  }
  const waiting = toast.loading(`Cloning ${slug}`)
  try {
    const folder = await window.api.glidebox?.git.clone(slug, parent)
    if (folder) {
      addFolders([folder])
      toast.success(`Cloned ${slug}`, { id: waiting })
      await loadRepos()
    }
  } catch (error) {
    toast.dismiss(waiting)
    reportFailure(error)
  }
}

function addFolders(added: readonly string[]): void {
  const folders = readFolders(glideboxSetting<string>('git.folders'))
  saveSetting({ 'git.folders': [...new Set([...folders, ...added])].join(':') })
}

export async function addFolder(): Promise<void> {
  const folder = await window.api.repos.pickFolder()
  if (folder) {
    addFolders([folder])
    // Once the setting has reached the store.
    setTimeout(() => void loadRepos().catch(reportFailure), 100)
  }
}

export const hideRepo = (id: string): void => {
  const hidden = readFolders(glideboxSetting<string>('git.hidden'))
  saveSetting({ 'git.hidden': [...new Set([...hidden, id])].join(':') })
  toast(`Hidden ${fileName(id)}`, {
    action: { label: 'Undo', onClick: () => saveSetting({ 'git.hidden': hidden.join(':') }) }
  })
}

/** Opens a page in GlideBox's own browser, where the user's settings put new browser tabs. */
export function openPage({ tabId, worktreeId }: GitTab, url: string): void {
  const state = useAppStore.getState()
  const groupId = state.unifiedTabsByWorktree[worktreeId]?.find(
    (tab) => tab.contentType === 'terminal' && tab.entityId === tabId
  )?.groupId
  state.createBrowserTab(worktreeId, url, {
    activate: true,
    ...(groupId ? { targetGroupId: placeNewTab(state, 'browser', worktreeId, groupId) } : {})
  })
}

/** Orca's workspace for a repo folder, which its own graph and message writer need. */
export const workspaceOf = (repo: string): string | null =>
  Object.values(selectWorktreesByRepo(useAppStore.getState()))
    .flat()
    .find(({ path }) => path === repo)?.id ?? null

export function openGraph({ tabId, worktreeId }: GitTab, repo: string): void {
  const workspace = workspaceOf(repo)
  if (!workspace) {
    return
  }
  const place = (): string | undefined => {
    const state = useAppStore.getState()
    const groupId = state.unifiedTabsByWorktree[worktreeId]?.find(
      ({ entityId }) => entityId === tabId
    )?.groupId
    return groupId ? placeNewTab(state, 'file', worktreeId, groupId) : undefined
  }
  void openGitGraph(workspace, place, worktreeId).catch(reportFailure)
}

/** Hands a repo and its problem to a Claude the user picks. */
export function sortOut({ worktreeId }: GitTab, repo: string, problem: string): void {
  const { left = 0, bottom = 0 } = document.activeElement?.getBoundingClientRect() ?? {}
  openAddToChatMenuAt({
    worktreeId,
    quote: `The git repo in ${repo} needs sorting out: ${problem}. Look at its state first and tell me what you would do. Ask me before you discard anything, rewrite commits or force push.`,
    launchSource: 'native_chat',
    onlyAgent: 'claude',
    x: left,
    y: bottom
  })
}
