import type { CheckState, Hub, HubRepo } from '../../shared/glidebox/git-tab'
import { ghExecFileAsync } from '../git/command-runner/hosted-cli/gh-exec-file'
import { failureText, plainError } from './git-run'

const MINE = '[OWNER, COLLABORATOR, ORGANIZATION_MEMBER]'
// Everything in one question. Who is asked to review comes from a search: asked for each pull request it costs ten
// times as much of GitHub's hourly allowance.
const QUERY = `{
  viewer {
    login
    repositories(first: 100, ownerAffiliations: ${MINE}, affiliations: ${MINE}, orderBy: {field: PUSHED_AT, direction: DESC}) {
      nodes {
        nameWithOwner name url isArchived
        vulnerabilityAlerts(states: OPEN, last: 1) { totalCount nodes { createdAt } }
        pullRequests(states: OPEN, first: 20, orderBy: {field: CREATED_AT, direction: DESC}) {
          nodes { number title url createdAt isDraft headRefName author { login } statusCheckRollup { state } }
        }
        defaultBranchRef {
          name
          target {
            oid
            ... on Commit {
              statusCheckRollup { state }
              history(first: 10) { nodes { oid messageHeadline committedDate url author { name user { login } } } }
            }
          }
        }
      }
    }
  }
  search(query: "is:pr is:open review-requested:@me", type: ISSUE, first: 50) {
    nodes { ... on PullRequest { url } }
  }
}`

type Rollup = { state: string } | null
type Answer = {
  viewer: {
    login: string
    repositories: {
      nodes: ({
        nameWithOwner: string
        name: string
        url: string
        isArchived: boolean
        vulnerabilityAlerts: { totalCount: number; nodes: { createdAt: string }[] } | null
        pullRequests: {
          nodes: {
            number: number
            title: string
            url: string
            createdAt: string
            isDraft: boolean
            headRefName: string
            author: { login: string } | null
            statusCheckRollup: Rollup
          }[]
        }
        defaultBranchRef: {
          name: string
          target: {
            oid: string
            statusCheckRollup?: Rollup
            history?: {
              nodes: {
                oid: string
                messageHeadline: string
                committedDate: string
                url: string
                author: { name: string | null; user: { login: string } | null } | null
              }[]
            }
          }
        } | null
      } | null)[]
    }
  }
  search: { nodes: ({ url?: string } | null)[] } | null
}

const checks = (rollup: Rollup | undefined): CheckState =>
  !rollup
    ? null
    : rollup.state === 'SUCCESS'
      ? 'ok'
      : rollup.state === 'FAILURE' || rollup.state === 'ERROR'
        ? 'failed'
        : 'running'

export function readHub(answer: Answer): Hub {
  const asked = new Set((answer.search?.nodes ?? []).map((node) => node?.url))
  return {
    login: answer.viewer.login,
    repos: answer.viewer.repositories.nodes.flatMap((repo): HubRepo[] => {
      // GitHub leaves out what this account may not see.
      if (!repo) {
        return []
      }
      const main = repo.defaultBranchRef
      const alert = repo.vulnerabilityAlerts?.nodes[0]
      return [
        {
          slug: repo.nameWithOwner,
          name: repo.name,
          url: repo.url,
          archived: repo.isArchived,
          branch: main?.name ?? null,
          head: main?.target.oid ?? null,
          checks: checks(main?.target.statusCheckRollup),
          alerts: repo.vulnerabilityAlerts?.totalCount ?? 0,
          newestAlert: alert ? Date.parse(alert.createdAt) : null,
          prs: repo.pullRequests.nodes.map((pr) => ({
            number: pr.number,
            title: pr.title,
            url: pr.url,
            author: pr.author?.login ?? 'Someone',
            created: Date.parse(pr.createdAt),
            branch: pr.headRefName,
            draft: pr.isDraft,
            checks: checks(pr.statusCheckRollup),
            wantsMe: asked.has(pr.url)
          })),
          commits: (main?.target.history?.nodes ?? []).map((commit) => ({
            oid: commit.oid,
            title: commit.messageHeadline,
            author: commit.author?.user?.login ?? commit.author?.name ?? 'Someone',
            date: Date.parse(commit.committedDate),
            url: commit.url
          }))
        }
      ]
    })
  }
}

/** Everything on GitHub the account gh is signed in to can reach. Throws a sentence for the person. */
export async function askHub(): Promise<Hub> {
  let text: string
  try {
    const args = ['api', 'graphql', '-f', `query=${QUERY}`]
    text = (await ghExecFileAsync(args, { timeout: 30_000 })).stdout
  } catch (error) {
    // When GitHub refuses one field it still answers the rest.
    const stdout = failureText(error, 'stdout')
    if (!stdout.includes('"viewer"')) {
      throw new Error(
        failureText(error, 'code') === 'ENOENT'
          ? 'GitHub needs its gh tool. Install it, then run "gh auth login" in a terminal.'
          : /auth login|not logged|authentication|401/i.test(failureText(error, 'message'))
            ? 'Not signed in to GitHub. Run "gh auth login" in a terminal.'
            : `GitHub did not answer: ${plainError(error)}`
      )
    }
    text = stdout
  }
  const { data: answer }: { data?: Answer } = JSON.parse(text)
  if (!answer?.viewer) {
    throw new Error('GitHub did not answer.')
  }
  return readHub(answer)
}
