import { create } from 'zustand'
import { hubMoved, joinRepos, readFolders } from '../../../../shared/glidebox/git-needs'
import {
  gitTabStartRepo,
  type GitView,
  type Hub,
  type RepoDetails,
  type RepoSummary
} from '../../../../shared/glidebox/git-tab'
import { extractIpcErrorMessage } from '@/runtime/errors/ipc-error'
import { useAppStore } from '@/store/index'
import { glideboxSetting } from '../glidebox-store'
import { createReads } from './git-reads'

// ---- Each tab

export type RepoSection =
  | 'changes'
  | 'commits'
  | 'branches'
  | 'prs'
  | 'stashes'
  | 'tags'
  | 'worktrees'

/** Kept for each tab, also after a restart. */
type Remembered = { view?: GitView; repo: string | null; section: RepoSection }

export type GitTabState = Remembered & {
  /** The highlighted repo, or the file or commit in an open one. */
  cursor: string | null
  query: string
  /** "Since you were away" fills the tab instead of the repos. */
  away: boolean
  /** Where the highlight was among the repos, for coming back. */
  from: string | null
}

const FRESH: GitTabState = {
  repo: null,
  section: 'changes',
  cursor: null,
  query: '',
  away: false,
  from: null
}
const STORAGE_KEY = 'glidebox.gitTabs'
const SEEN_KEY = 'glidebox.gitSeenAt'
const MAX_REMEMBERED = 100

export const useGitTabs = create<Record<string, GitTabState>>(() => ({}))
export const gitTab = (tabId: string): GitTabState | undefined => useGitTabs.getState()[tabId]

function rememberedTabs(): Record<string, Remembered> {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}')
    return saved && typeof saved === 'object' ? { ...saved } : {}
  } catch {
    return {}
  }
}

export function startGitTab(tabId: string, shell: string): void {
  if (!gitTab(tabId)) {
    const start = { ...FRESH, repo: gitTabStartRepo(shell) }
    useGitTabs.setState({ [tabId]: { ...start, ...rememberedTabs()[tabId] } })
  }
}

export function patchGitTab(tabId: string, changes: Partial<GitTabState>): void {
  const now = gitTab(tabId)
  if (!now) {
    return
  }
  const next = { ...now, ...changes }
  useGitTabs.setState({ [tabId]: next })
  const { view, repo, section } = next
  if (view === now.view && repo === now.repo && section === now.section) {
    return
  }
  const { [tabId]: _previous, ...others } = rememberedTabs()
  const kept = Object.fromEntries(Object.entries(others).slice(1 - MAX_REMEMBERED))
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ ...kept, [tabId]: { view, repo, section } satisfies Remembered })
    )
  } catch {
    // Only the next launch depends on this.
  }
}

export const viewOf = (state: GitTabState | undefined): GitView =>
  state?.view ?? glideboxSetting<GitView>('git.view')

export function openRepo(tabId: string, repo: string, section: RepoSection = 'changes'): void {
  const from = gitTab(tabId)?.cursor ?? null
  patchGitTab(tabId, { repo, section, cursor: null, query: '', away: false, from })
  void loadDetails(repo)
}

export const closeRepo = (tabId: string): void =>
  patchGitTab(tabId, { repo: null, cursor: gitTab(tabId)?.from ?? null, query: '' })

// ---- What all tabs share

const DAY = 86_400_000

type GitData = {
  /** Null until they were read for the first time. */
  repos: RepoSummary[] | null
  /** When that was. */
  at: number
  hub: Hub | null
  hubError: string | null
  details: Record<string, RepoDetails>
  errors: Record<string, string>
  /** What is being done in a repo right now. */
  busy: Record<string, string>
  /** The commit message being written in each repo. */
  drafts: Record<string, string>
  /** Everything on GitHub up to then has been seen. */
  seenAt: number
}

export const useGit = create<GitData>(() => ({
  repos: null,
  at: Date.now(),
  hub: null,
  hubError: null,
  details: {},
  errors: {},
  busy: {},
  drafts: {},
  // The first time, the last week counts as news.
  seenAt: Number(localStorage.getItem(SEEN_KEY)) || Date.now() - 7 * DAY
}))

export function markSeen(): void {
  const seenAt = Date.now()
  localStorage.setItem(SEEN_KEY, String(seenAt))
  useGit.setState({ seenAt })
}

/** The workspace of each Git tab on screen; a worktree is a repo folder of its own. */
export const workspaces = new Map<string, string>()

function projectPaths(): string[] {
  const projects = useAppStore
    .getState()
    .repos.filter(
      ({ connectionId, executionHostId, kind }) =>
        // ponytail: repos on other machines are left out; they need git run over there.
        !connectionId && (!executionHostId || executionHostId === 'local') && kind !== 'folder'
    )
    .map(({ path }) => path)
  return [...new Set([...workspaces.values(), ...projects])]
}

const reads = createReads()

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b)

const ALL = ''

/** `fresh` is for after a change: a read that is already under way may have missed it. */
export const loadRepos = (fresh = false): Promise<void> =>
  reads.read(ALL, fresh, async () => {
    const folders = readFolders(glideboxSetting<string>('git.folders'))
    const next = await window.api.glidebox?.git.repos(projectPaths(), folders)
    const { repos } = useGit.getState()
    useGit.setState({
      at: Date.now(),
      ...(next && !same(next, repos) ? { repos: next } : {})
    })
  })

export async function loadHub(now = false): Promise<void> {
  if (!glideboxSetting<boolean>('git.github')) {
    useGit.setState({ hub: null, hubError: null })
    return
  }
  try {
    const hub = await window.api.glidebox?.git.hub(now)
    if (hub && !same(hub, useGit.getState().hub)) {
      useGit.setState({ hub })
    }
    useGit.setState({ hubError: null })
  } catch (error) {
    // The last answer stays; the sentence says it may be old.
    useGit.setState({ hubError: extractIpcErrorMessage(error, 'GitHub did not answer.') })
  }
}

const fetched = new Set<string>()

/** Fetches only the repos whose main branch moved on GitHub, each once for every move. */
export async function fetchMoved(): Promise<void> {
  const { repos, hub } = useGit.getState()
  const moved = joinRepos(repos ?? [], hub).filter(
    (row) => hubMoved(row) && !fetched.has(`${row.id}:${row.hub?.head}`)
  )
  for (const { id, hub: there } of moved) {
    fetched.add(`${id}:${there?.head}`)
    // Not reached: the row goes on saying that there are new commits, with a Fetch button.
    await window.api.glidebox?.git.act(id, { do: 'fetch' }).catch(() => {})
  }
  if (moved.length > 0) {
    await loadRepos(true)
  }
}

export async function refreshAll(now = false): Promise<void> {
  await Promise.all([loadRepos(), loadHub(now)])
  await fetchMoved()
}

/** For the timer: git needs a fifth of a second in a big repo, so there it looks less often. */
export const pollDetails = (repo: string): Promise<void> =>
  reads.isResting(repo) ? Promise.resolve() : loadDetails(repo)

export const loadDetails = (repo: string, fresh = false): Promise<void> =>
  reads.read(repo, fresh, () => readDetails(repo))

async function readDetails(repo: string): Promise<void> {
  try {
    const next = await window.api.glidebox?.git.details(repo)
    const { details, errors } = useGit.getState()
    if (next && !same(next, details[repo])) {
      useGit.setState({ details: { ...details, [repo]: next } })
    }
    if (errors[repo]) {
      useGit.setState({ errors: { ...errors, [repo]: '' } })
    }
  } catch (error) {
    const said = extractIpcErrorMessage(error, 'This repo cannot be read.')
    useGit.setState(({ errors }) => ({ errors: { ...errors, [repo]: said } }))
  }
}
