import { toast } from 'sonner'
import { repoNameFrom, type GitNeed, type RepoRow } from '../../../../shared/glidebox/git-needs'
import type { GitAction } from '../../../../shared/glidebox/git-tab'
import { fileName } from '../../../../shared/glidebox/file-browser'
import { reportFailure } from '../files/file-browser-tabs'
import { cloneRepo, openPage, type GitTab } from './git-openers'
import { loadDetails, loadHub, loadRepos, openRepo, useGit } from './git-state'

const DOING: Partial<Record<GitAction['do'], string>> = {
  push: 'Pushing',
  pushBranch: 'Pushing',
  pull: 'Pulling',
  fetch: 'Fetching',
  publish: 'Backing up',
  commit: 'Committing'
}

const running = new Map<string, number>()
const undoToast = (repo: string): string => `glidebox-undo:${repo}`

/** Does it, shows the result, and answers whether it worked. */
export async function act(repo: string, action: GitAction): Promise<boolean> {
  const setBusy = (doing: string): void =>
    useGit.setState(({ busy }) => ({ busy: { ...busy, [repo]: doing } }))
  setBusy(DOING[action.do] ?? 'Working')
  running.set(repo, (running.get(repo) ?? 0) + 1)
  // Undo takes back the newest thing, which is no longer the one that message is about.
  toast.dismiss(undoToast(repo))
  try {
    await window.api.glidebox?.git.act(repo, action)
    return true
  } catch (error) {
    reportFailure(error)
    return false
  } finally {
    await Promise.all([loadDetails(repo, true), loadRepos(true).catch(() => {})])
    const left = (running.get(repo) ?? 1) - 1
    running.set(repo, left)
    if (left === 0) {
      setBusy('')
    }
  }
}

const undo = (repo: string): void => void act(repo, { do: 'undo' })
const saidWithUndo = (repo: string, text: string): void => {
  toast(text, { id: undoToast(repo), action: { label: 'Undo', onClick: () => undo(repo) } })
}

const files = (n: number): string => `${n} ${n === 1 ? 'file' : 'files'}`

export async function discard(tab: GitTab, repo: string, paths: string[]): Promise<void> {
  if (paths.length === 0) {
    return
  }
  const shown = paths.slice(0, 8).map((path) => path.split('/').at(-1))
  const more = paths.length - shown.length
  const yes = await tab.confirm({
    title: `Discard the changes in ${paths.length === 1 ? shown[0] : files(paths.length)}?`,
    description: `${paths.length === 1 ? 'The file goes' : `${shown.join(', ')}${more > 0 ? ` and ${more} more` : ''} go`} back to what is staged or committed. GlideBox keeps a copy for 30 days, so you can undo this.`,
    confirmLabel: 'Discard',
    confirmVariant: 'destructive'
  })
  if (yes && (await act(repo, { do: 'discard', paths }))) {
    saidWithUndo(repo, `Discarded the changes in ${files(paths.length)}`)
  }
}

/** A few lines are quickly looked over, so these go without a question, but with an Undo. */
export async function discardLines(repo: string, path: string, patch: string): Promise<void> {
  if (await act(repo, { do: 'discardLines', path, patch })) {
    saidWithUndo(repo, `Discarded lines in ${fileName(path)}`)
  }
}

export async function commit(repo: string, amend: boolean, stageFirst: string[]): Promise<boolean> {
  const message = useGit.getState().drafts[repo]?.trim() ?? ''
  if (
    !message ||
    (stageFirst.length > 0 && !(await act(repo, { do: 'stage', paths: stageFirst })))
  ) {
    return false
  }
  const done = await act(repo, { do: 'commit', message, amend })
  if (done) {
    setDraft(repo, '')
    saidWithUndo(repo, amend ? 'Changed the last commit' : 'Committed')
  }
  return done
}

export const setDraft = (repo: string, text: string): void =>
  useGit.setState(({ drafts }) => ({ drafts: { ...drafts, [repo]: text } }))

export async function publish(tab: GitTab, repo: string): Promise<void> {
  const changes = useGit.getState().repos?.find(({ path }) => path === repo)?.changes ?? 0
  let name = ''
  const yes = await tab.confirm({
    title: `Back up ${fileName(repo)} to GitHub?`,
    description: `This makes a private repo that only you can see, and pushes the current branch with all its commits.${changes > 0 ? ` Your ${changes} uncommitted ${changes === 1 ? 'change stays' : 'changes stay'} on this Mac until you commit and push.` : ''}`,
    confirmLabel: 'Back up',
    fields: {
      inputs: [{ id: 'name', label: 'Name on GitHub', defaultValue: repoNameFrom(fileName(repo)) }],
      onConfirmed: (values) => {
        name = values.name.trim()
      }
    }
  })
  if (yes && name && (await act(repo, { do: 'publish', name }))) {
    toast.success(`${fileName(repo)} is on GitHub, in a private repo`)
    void loadHub(true)
  }
}

export async function newBranch(tab: GitTab, repo: string): Promise<void> {
  let branch = ''
  const yes = await tab.confirm({
    title: 'New branch',
    description: 'It starts from where you are now, and takes your uncommitted changes along.',
    confirmLabel: 'Make branch',
    fields: {
      inputs: [{ id: 'name', label: 'Name' }],
      onConfirmed: (values) => {
        branch = values.name.trim().replace(/\s+/g, '-')
      }
    }
  })
  if (yes && branch) {
    await act(repo, { do: 'createBranch', branch })
  }
}

export async function deleteBranch(tab: GitTab, repo: string, branch: string): Promise<void> {
  const alone = useGit.getState().repos?.find(({ path }) => path === repo)?.onlyHere
  const yes = await tab.confirm({
    title: `Delete the branch ${branch}?`,
    description: alone?.includes(branch)
      ? 'It has commits that are nowhere else. GlideBox keeps them for 30 days, so you can undo this.'
      : 'Only on this Mac. You can undo this.',
    confirmLabel: 'Delete branch',
    confirmVariant: 'destructive'
  })
  if (yes && (await act(repo, { do: 'deleteBranch', branch }))) {
    saidWithUndo(repo, `Deleted ${branch}`)
  }
}

export async function stash(tab: GitTab, repo: string): Promise<void> {
  let message = ''
  const yes = await tab.confirm({
    title: 'Put your changes aside?',
    description:
      'All uncommitted changes move to the stash, new files too, until you take them back.',
    confirmLabel: 'Put aside',
    fields: {
      inputs: [{ id: 'name', label: 'Name for it' }],
      onConfirmed: (values) => {
        message = values.name.trim()
      }
    }
  })
  if (yes && (await act(repo, { do: 'stash', message }))) {
    saidWithUndo(repo, 'Put your changes aside')
  }
}

export async function dropStash(tab: GitTab, repo: string, oid: string): Promise<void> {
  const yes = await tab.confirm({
    title: 'Delete this stash?',
    description: 'GlideBox keeps a copy for 30 days, so you can undo this.',
    confirmLabel: 'Delete stash',
    confirmVariant: 'destructive'
  })
  if (yes && (await act(repo, { do: 'dropStash', oid }))) {
    saidWithUndo(repo, 'Deleted the stash')
  }
}

/** Does what a repo's button says. */
export function answerNeed(tab: GitTab, row: RepoRow, need: GitNeed): void {
  const { id, hub } = row
  switch (need) {
    case 'publish':
      return void publish(tab, id)
    case 'push':
    case 'pull':
    case 'fetch':
      return void act(id, { do: need }).then(
        (done) => done && toast.success(`${row.name}: ${need === 'pull' ? 'pulled' : `${need}ed`}`)
      )
    case 'review':
      return openRepo(tab.tabId, id)
    case 'open':
      return openRepo(tab.tabId, id, row.local?.onlyHere.length ? 'branches' : 'changes')
    case 'clone':
      return void cloneRepo(id)
    case 'prs':
      return openPage(
        tab,
        hub?.prs.find(({ wantsMe }) => wantsMe)?.url ??
          (hub?.prs.length === 1 ? hub.prs[0].url : `${hub?.url}/pulls`)
      )
    case 'alerts':
      return openPage(tab, `${hub?.url}/security/dependabot`)
    case 'checks':
      return openPage(tab, `${hub?.url}/actions`)
  }
}
