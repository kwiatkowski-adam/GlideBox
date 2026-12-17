// A Git tab is saved as a terminal tab whose shell has this name, like a file browser. No program runs in it.

const SHELL = 'glidebox-git'

/** What a Git tab saves as its shell; `repo` is the folder of the repo to open first. */
export const gitTabShell = (repo?: string): string => (repo ? `${SHELL}:${repo}` : SHELL)
export const isGitTabShell = (shell: string | null | undefined): boolean =>
  shell === SHELL || shell?.startsWith(`${SHELL}:`) === true
export const gitTabStartRepo = (shell: string): string | null =>
  shell.slice(SHELL.length + 1) || null

export type GitView = 'table' | 'inbox' | 'tracks'

/** M changed, A new, D deleted, R renamed, T another kind of file, U in conflict. */
export const GIT_CODES = ['M', 'A', 'D', 'R', 'T', 'U'] as const
export type GitCode = (typeof GIT_CODES)[number]
export type GitFile = {
  path: string
  /** Where a renamed file was. */
  from?: string
  staged: GitCode | null
  unstaged: GitCode | null
  untracked: boolean
}

export type GitStatus = {
  /** Null when no branch is checked out. */
  branch: string | null
  /** Null before the first commit. */
  head: string | null
  upstream: string | null
  ahead: number
  behind: number
  files: GitFile[]
}

export type RepoSummary = Omit<GitStatus, 'files'> & {
  path: string
  name: string
  changes: number
  conflicts: number
  /** Commits of the current branch that no remote has. */
  unpushed: number
  /** Other branches with commits that no remote has. */
  onlyHere: string[]
  /** The remote pushes go to; null without any. `slug` is owner/name on GitHub. */
  remote: { name: string; slug: string | null } | null
  /** What this Mac last saw of every branch on the remote, by branch name. */
  seen: Record<string, string>
  /** Milliseconds since 1970. */
  lastCommit: number | null
  error?: string
}

export type CheckState = 'ok' | 'failed' | 'running' | null
export type HubPullRequest = {
  number: number
  title: string
  url: string
  author: string
  created: number
  branch: string
  draft: boolean
  checks: CheckState
  /** The person signed in was asked to review it. */
  wantsMe: boolean
}
export type HubCommit = { oid: string; title: string; author: string; date: number; url: string }
export type HubRepo = {
  slug: string
  name: string
  url: string
  archived: boolean
  branch: string | null
  head: string | null
  checks: CheckState
  alerts: number
  newestAlert: number | null
  prs: HubPullRequest[]
  commits: HubCommit[]
}
export type Hub = { login: string; repos: HubRepo[] }

export type GitCommit = {
  oid: string
  title: string
  author: string
  date: number
  refs: string[]
  /** No remote has it. */
  local: boolean
}
export type GitBranch = {
  name: string
  current: boolean
  upstream: string | null
  ahead: number
  behind: number
  /** Its upstream was deleted. */
  gone: boolean
  date: number
}
export type GitOperation = 'merge' | 'rebase' | 'cherry-pick' | 'revert'
export type RepoDetails = GitStatus & {
  files: (GitFile & { added: number; removed: number })[]
  commits: GitCommit[]
  branches: GitBranch[]
  remoteBranches: string[]
  stashes: { ref: string; oid: string; title: string; date: number }[]
  tags: { name: string; date: number }[]
  worktrees: { path: string; branch: string | null }[]
  operation: GitOperation | null
  /** What Undo would take back, e.g. "discard"; null when there is nothing. */
  undo: string | null
}

// ---- What the window can ask for

export type GitAction =
  | { do: 'stage' | 'unstage' | 'discard'; paths: string[] }
  | { do: 'stageLines' | 'unstageLines' | 'discardLines'; path: string; patch: string }
  | { do: 'commit'; message: string; amend: boolean }
  | { do: 'push' | 'pull' | 'fetch' | 'undo' }
  | { do: 'pushBranch' | 'switch' | 'createBranch' | 'deleteBranch'; branch: string }
  | { do: 'stash'; message: string }
  | { do: 'applyStash' | 'dropStash'; oid: string }
  | { do: 'stop'; operation: GitOperation }
  | { do: 'publish'; name: string }

export type DiffRequest =
  | { of: 'file'; path: string; staged: boolean; untracked: boolean }
  | { of: 'commit'; oid: string }

export type DiffLine = {
  kind: 'same' | 'add' | 'del'
  text: string
  old: number | null
  now: number | null
  /** The file ends here without a line break. */
  noBreak?: boolean
}
export type DiffHunk = { lines: DiffLine[]; oldStart: number; newStart: number }
export type DiffFile = { path: string; header: string[]; hunks: DiffHunk[]; binary: boolean }
