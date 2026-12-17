import { focusFileList } from '../files/file-list-focus'
import { act, answerNeed, discard, stash } from './git-commands'
import { openPage, type GitTab } from './git-openers'
import type { Row } from './git-rows'
import {
  closeRepo,
  gitTab,
  openRepo,
  patchGitTab,
  useGit,
  viewOf,
  type GitTabState
} from './git-state'
import { chosenSide, fileSides } from './open-repo'
import { toggleStaged } from './RepoParts'

type Context = {
  tab: GitTab
  state: GitTabState
  rows: Row[]
  row: Row | undefined
  refresh: () => void
}

const VIEWS = { 1: 'inbox', 2: 'table', 3: 'tracks' } as const

/** Keys of the Git tab. Inside a repo they are lazygit's, where the same thing exists. */
export function gitKey(event: React.KeyboardEvent<HTMLElement>, context: Context): void {
  const { target, currentTarget, key } = event
  const { tab, state } = context
  if (
    !(target instanceof HTMLElement) ||
    // Menus and dialogs are drawn elsewhere, but their keys pass here too.
    !currentTarget.contains(target) ||
    event.metaKey ||
    event.ctrlKey ||
    event.altKey
  ) {
    return
  }
  if (target.closest('input, textarea')) {
    // Escape leaves the commit message, which stays as it is.
    if (key === 'Escape' && target.tagName === 'TEXTAREA') {
      event.stopPropagation()
      target.blur()
      focusFileList(tab.tabId)
    }
    return
  }
  if (target.closest('button') && key !== 'Escape') {
    return
  }
  const run =
    common(currentTarget, key, context) ??
    (state.repo ? inRepo : inRepos)(currentTarget, key, context)
  if (run) {
    event.preventDefault()
    event.stopPropagation()
    run()
  }
}

type Run = (() => void) | null

function common(root: HTMLElement, key: string, { tab, refresh }: Context): Run {
  if (key === '1' || key === '2' || key === '3') {
    return () => patchGitTab(tab.tabId, { view: VIEWS[key] })
  }
  if (key === 'r') {
    return refresh
  }
  return key === 'ArrowDown' || key === 'ArrowUp' || key === 'j' || key === 'k'
    ? () => step(root, tab.tabId, key === 'ArrowDown' || key === 'j' ? 1 : -1)
    : null
}

/** Goes to the next row on screen, so the order is always the one the user sees. */
function step(root: HTMLElement, tabId: string, by: number): void {
  const rows = [...root.querySelectorAll<HTMLElement>('[data-row]')]
  const at = rows.findIndex((row) => row.getAttribute('aria-selected') === 'true')
  const next = rows[at === -1 ? 0 : Math.min(rows.length - 1, Math.max(0, at + by))]
  if (next) {
    next.scrollIntoView({ block: 'nearest' })
    patchGitTab(tabId, { cursor: next.dataset.row })
  }
}

function inRepos(root: HTMLElement, key: string, { tab, state, row }: Context): Run {
  const { tabId } = tab
  if (key === '/') {
    return () => root.querySelector<HTMLElement>('.gbf-search input')?.focus()
  }
  if (key === 'Escape' && (state.away || state.query)) {
    return () => patchGitTab(tabId, { away: false, query: '' })
  }
  if (key === 'Enter' && row) {
    return () =>
      row.local ? openRepo(tabId, row.id) : row.hub ? openPage(tab, row.hub.url) : undefined
  }
  const { act: wanted } = row?.state ?? {}
  return key === 'ArrowRight' && row && wanted && viewOf(state) === 'tracks'
    ? () => answerNeed(tab, row, wanted.need)
    : null
}

const WAIT = new Set([' ', 'a', 'd', 'c', 's', 'z', 'f', 'p', 'P'])
const WAIT_MS = 2000

/** A key pressed while git is still at work waits for it, but not so long that it comes as a surprise. */
function afterWork(repo: string, run: () => void): void {
  const stop = useGit.subscribe(() => {
    if (!useGit.getState().busy[repo]) {
      end()
      run()
    }
  })
  const expiry = setTimeout(stop, WAIT_MS)
  const end = (): void => {
    stop()
    clearTimeout(expiry)
  }
}

function inRepo(root: HTMLElement, key: string, context: Context): Run {
  const { tab, state } = context
  const repo = state.repo ?? ''
  const { details: all, busy } = useGit.getState()
  const details = all[repo]
  if (key === 'Escape' || key === 'Backspace') {
    return () => {
      closeRepo(tab.tabId)
      requestAnimationFrame(() => focusFileList(tab.tabId))
    }
  }
  if (!details) {
    return null
  }
  if (busy[repo]) {
    return WAIT.has(key)
      ? () =>
          afterWork(repo, () => {
            if (gitTab(tab.tabId)?.repo === repo) {
              inRepo(root, key, context)?.()
            }
          })
      : null
  }
  const { open } = fileSides(details.files)
  const inFiles =
    !state.cursor?.startsWith('c:') && (viewOf(state) !== 'table' || state.section === 'changes')
  const side = inFiles ? chosenSide(details, state.cursor) : undefined
  switch (key) {
    case ' ':
      return side ? () => toggleStaged(repo, [side], side.staged) : null
    case 'a':
      return () => toggleStaged(repo, open, false)
    case 'd':
      return side && !side.staged ? () => void discard(tab, repo, [side.file.path]) : null
    case 'c':
      return () => root.querySelector<HTMLElement>('.gbg-commit textarea')?.focus()
    case 's':
      return details.files.length > 0 && details.head ? () => void stash(tab, repo) : null
    case 'z':
      return details.undo ? () => void act(repo, { do: 'undo' }) : null
    case 'f':
      return () => void act(repo, { do: 'fetch' })
    case 'p':
      return details.upstream ? () => void act(repo, { do: 'pull' }) : null
    case 'P':
      return () => void act(repo, { do: 'push' })
    default:
      return null
  }
}
