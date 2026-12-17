import type { Hub, HubRepo, RepoSummary } from './git-tab'

// ---- What needs the person

export type RepoRow = {
  /** The folder, or the GitHub name of a repo that is not on this Mac. */
  id: string
  name: string
  local: RepoSummary | null
  hub: HubRepo | null
}
export type GitNeed =
  | 'publish'
  | 'push'
  | 'pull'
  | 'fetch'
  | 'review'
  | 'prs'
  | 'alerts'
  | 'checks'
  | 'clone'
  | 'open'
export type RepoState = {
  /** `mac`: work that exists only on this Mac. `fine` and `away` (not on this Mac) need nothing. */
  level: 'mac' | 'waiting' | 'fine' | 'away'
  /** One sentence without a full stop. */
  say: string
  act: { need: GitNeed; label: string } | null
  /** How it compares with GitHub, in a word or three. */
  sync: string
  tone: 'bad' | 'warn' | 'quiet'
}

const count = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`
const DAY = 86_400_000

/** Whether GitHub's main branch has moved since this Mac last fetched. */
export const hubMoved = ({ local, hub }: RepoRow): boolean =>
  Boolean(hub?.branch && hub.head && local?.remote && local.seen[hub.branch] !== hub.head)

/** What a repo needs, worst first. `staleDays`: changes count once the last commit is older than that. */
export function repoState(
  row: RepoRow,
  { now, staleDays }: { now: number; staleDays: number }
): RepoState {
  const { local, hub } = row
  const prs = hub?.prs ?? []
  const asked = prs.find(({ wantsMe }) => wantsMe)
  const openPr = { need: 'prs', label: 'Open pull request' } as const
  if (!local) {
    if (asked) {
      const say = `${asked.author} asks for your review`
      return { level: 'waiting', say, act: openPr, sync: 'Only on GitHub', tone: 'quiet' }
    }
    const act = { need: 'clone', label: 'Clone' } as const
    return { level: 'away', say: 'Not on this Mac', act, sync: 'Only on GitHub', tone: 'quiet' }
  }
  if (local.error) {
    const act = { need: 'open', label: 'Open' } as const
    return { level: 'waiting', say: local.error, act, sync: '', tone: 'warn' }
  }
  const branch = local.branch ?? 'This commit'
  const reasons: { mac?: boolean; say: string; need: GitNeed; label: string }[] = []
  const add = (when: unknown, say: string, need: GitNeed, label: string, mac = false): void => {
    if (when) {
      reasons.push({ mac, say, need, label })
    }
  }
  const { changes, conflicts, unpushed, behind, onlyHere, lastCommit } = local
  const stale = changes > 0 && (lastCommit === null || now - lastCommit >= staleDays * DAY)
  const commits = local.head !== null
  const onlyCopy = !commits
    ? `${count(changes, 'change')} ${changes === 1 ? 'exists' : 'exist'}`
    : changes > 0
      ? `${count(changes, 'change')} and every commit exist`
      : 'Every commit exists'
  if (!local.remote) {
    add(
      commits || changes > 0,
      `${onlyCopy} only on this Mac`,
      commits ? 'publish' : 'review',
      commits ? 'Back up to GitHub' : 'Review changes',
      true
    )
  }
  add(conflicts, `${count(conflicts, 'file')} in conflict`, 'review', 'Resolve')
  if (local.remote) {
    add(
      unpushed && !behind,
      `${count(unpushed, 'commit')} on ${branch} ${unpushed === 1 ? 'is' : 'are'} not pushed`,
      'push',
      `Push ${unpushed}`,
      true
    )
    add(
      unpushed && behind,
      `${branch} is ${unpushed} ahead and ${behind} behind`,
      'open',
      'Open',
      true
    )
    add(
      behind && !unpushed,
      `${branch} is ${count(behind, 'commit')} behind`,
      'pull',
      `Pull ${behind}`
    )
    add(
      onlyHere.length,
      onlyHere.length === 1
        ? `${onlyHere[0]} is not on GitHub`
        : `${onlyHere.length} branches are not on GitHub`,
      'open',
      'Show branches',
      true
    )
  }
  const moved = hubMoved(row)
  add(moved && !behind, `New commits on ${hub?.branch}`, 'fetch', 'Fetch')
  add(hub?.checks === 'failed', `Checks failed on ${hub?.branch}`, 'checks', 'Show checks')
  add(asked, `${asked?.author} asks for your review`, openPr.need, openPr.label)
  add(
    !asked && prs.length,
    prs.length === 1
      ? `${prs[0].author} has a pull request open`
      : `${prs.length} pull requests are open`,
    'prs',
    prs.length === 1 ? 'Open pull request' : 'Show pull requests'
  )
  add(
    stale && local.remote,
    `${count(changes, 'change')} not committed${lastCommit === null ? '' : ` since ${dayLabel(lastCommit)}`}`,
    'review',
    'Review changes'
  )
  add(hub?.alerts, `${count(hub?.alerts ?? 0, 'security alert')}`, 'alerts', 'Show alerts')

  const sync: Pick<RepoState, 'sync' | 'tone'> = !local.remote
    ? { sync: 'No GitHub repo', tone: 'bad' }
    : unpushed && behind
      ? { sync: `${unpushed} ahead, ${behind} behind`, tone: 'warn' }
      : unpushed
        ? { sync: `${unpushed} to push`, tone: 'warn' }
        : behind
          ? { sync: `${behind} to pull`, tone: 'warn' }
          : moved
            ? { sync: `${hub?.branch} moved`, tone: 'warn' }
            : { sync: 'In sync', tone: 'quiet' }
  const [first, second] = reasons
  if (!first) {
    return { level: 'fine', say: 'Nothing to do', act: null, ...sync }
  }
  const say = second ? `${first.say}, ${second.say}` : first.say
  return {
    level: reasons.some(({ mac }) => mac) ? 'mac' : 'waiting',
    say,
    act: { need: first.need, label: first.label },
    ...sync
  }
}

const LEVELS: readonly RepoState['level'][] = ['mac', 'waiting', 'fine', 'away']
export const byNeed = (a: RepoState, b: RepoState): number =>
  LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level)

/** Repos on this Mac beside those on GitHub, each once. */
export function joinRepos(locals: readonly RepoSummary[], hub: Hub | null): RepoRow[] {
  const bySlug = new Map((hub?.repos ?? []).map((repo) => [repo.slug.toLowerCase(), repo]))
  const here = new Set<string>()
  const rows = locals.map((local): RepoRow => {
    const slug = local.remote?.slug?.toLowerCase()
    const found = (slug && bySlug.get(slug)) || null
    if (slug) {
      here.add(slug)
    }
    return { id: local.path, name: local.name, local, hub: found }
  })
  for (const repo of hub?.repos ?? []) {
    if (!here.has(repo.slug.toLowerCase()) && !repo.archived) {
      rows.push({ id: repo.slug, name: repo.name, local: null, hub: repo })
    }
  }
  return rows
}

// ---- Since you were away

export type AwayEvent = {
  id: string
  kind: 'commit' | 'pr' | 'failed' | 'alert'
  text: string
  repo: string
  date: number
  url: string
}

/** What others did on GitHub after `since`, newest first. */
export function awayEvents(hub: Hub | null, since: number): AwayEvent[] {
  const events = (hub?.repos ?? []).flatMap((repo): AwayEvent[] => {
    const add = (
      kind: AwayEvent['kind'],
      key: string,
      text: string,
      date: number,
      url: string
    ) => ({
      id: `${repo.slug}:${kind}:${key}`,
      kind,
      text,
      repo: repo.name,
      date,
      url
    })
    const commits = repo.commits.filter(({ author, date }) => author !== hub?.login && date > since)
    const last = repo.commits[0]
    return [
      ...(commits.length > 0
        ? [
            add(
              'commit',
              commits[0].oid,
              commits.length === 1
                ? `${commits[0].author} pushed "${commits[0].title}"`
                : `${commits.length} new commits on ${repo.branch}`,
              commits[0].date,
              commits[0].url
            )
          ]
        : []),
      ...repo.prs
        .filter(({ author, created }) => author !== hub?.login && created > since)
        .map((pr) =>
          add(
            'pr',
            String(pr.number),
            pr.wantsMe
              ? `${pr.author} asks for your review of "${pr.title}"`
              : `${pr.author} opened "${pr.title}"`,
            pr.created,
            pr.url
          )
        ),
      ...(repo.checks === 'failed' && last && last.date > since
        ? [add('failed', last.oid, `Checks failed on ${repo.branch}`, last.date, last.url)]
        : []),
      ...(repo.newestAlert && repo.newestAlert > since
        ? [
            add(
              'alert',
              String(repo.newestAlert),
              `New security alert, ${repo.alerts} open`,
              repo.newestAlert,
              `${repo.url}/security/dependabot`
            )
          ]
        : [])
    ]
  })
  return events.toSorted((a, b) => b.date - a.date)
}

// ---- Words

export function dayLabel(date: number, now = new Date()): string {
  const day = new Date(date)
  const start = (d: Date): number => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
  const ago = Math.round((start(now) - start(day)) / DAY)
  return ago === 0
    ? 'today'
    : ago === 1
      ? 'yesterday'
      : day.toLocaleDateString('en-GB', {
          day: 'numeric',
          month: 'short',
          ...(day.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' })
        })
}

export const capital = (text: string): string => text.slice(0, 1).toUpperCase() + text.slice(1)

/** Folders are one setting, separated as in PATH. */
export const readFolders = (setting: string): string[] =>
  setting
    .split(':')
    .map((folder) => folder.trim())
    .filter(Boolean)

/** A repo name GitHub accepts, from a folder's name. */
export const repoNameFrom = (folder: string): string =>
  folder.replace(/[^\w.-]+/g, '-').replace(/^-+|-+$/g, '') || 'repo'
