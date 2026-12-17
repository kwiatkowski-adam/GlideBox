import { useMemo } from 'react'
import {
  awayEvents,
  byNeed,
  joinRepos,
  readFolders,
  repoState,
  type AwayEvent,
  type RepoRow,
  type RepoState
} from '../../../../shared/glidebox/git-needs'
import { useGlideboxSetting } from '../glidebox-store'
import { useGit } from './git-state'

export type Row = RepoRow & { state: RepoState; here: boolean }

const ORDER = { mac: 0, waiting: 0, fine: 1, away: 2 }

/** Every repo, this workspace's first, then what needs the user, worst first. */
export function useRows(query: string, workspace: string): { all: Row[]; rows: Row[] } {
  const repos = useGit((git) => git.repos)
  const hub = useGit((git) => git.hub)
  const at = useGit((git) => git.at)
  const hidden = useGlideboxSetting<string>('git.hidden')
  const staleDays = Number(useGlideboxSetting<string>('git.staleDays'))
  // Days are all that counts, so the sentences are not built again at every look.
  const day = Math.floor(at / 3_600_000) * 3_600_000
  const all = useMemo(() => {
    const out = new Set(readFolders(hidden))
    return joinRepos(repos ?? [], hub)
      .filter(({ id }) => !out.has(id))
      .map((row) => ({
        ...row,
        here: row.id === workspace,
        state: repoState(row, { now: day, staleDays })
      }))
      .toSorted((a, b) => Number(b.here) - Number(a.here) || byNeed(a.state, b.state))
  }, [repos, hub, hidden, day, staleDays, workspace])
  const rows = useMemo(() => {
    const text = query.trim().toLowerCase()
    return text
      ? all.filter(({ name, local }) =>
          [name, local?.branch ?? ''].some((part) => part.toLowerCase().includes(text))
        )
      : all
  }, [all, query])
  return { all, rows }
}

/** The rows under their headings, in the order the table shows them. */
export function groupRows(rows: readonly Row[]): { title: string; rows: Row[] }[] {
  const titles = ['Needs you', 'In order', 'Only on GitHub']
  return [
    { title: 'This workspace', rows: rows.filter(({ here }) => here) },
    ...titles.map((title, i) => ({
      title,
      rows: rows.filter((row) => !row.here && ORDER[row.state.level] === i)
    }))
  ].filter((group) => group.rows.length > 0)
}

export function useAway(): AwayEvent[] {
  const hub = useGit((git) => git.hub)
  const seenAt = useGit((git) => git.seenAt)
  return useMemo(() => awayEvents(hub, seenAt), [hub, seenAt])
}
