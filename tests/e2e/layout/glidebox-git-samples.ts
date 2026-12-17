// Made-up repos and a stand-in for gh, for the Git tab's test and its README film.
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

export const git = (folder: string, ...args: string[]): string =>
  execFileSync('git', ['-c', 'user.name=Robin', '-c', 'user.email=robin@example.com', ...args], {
    cwd: folder,
    encoding: 'utf8',
    stdio: ['pipe', 'pipe', 'pipe']
  }).trim()

const LINES = Array.from({ length: 24 }, (_, i) => `const line${i + 1} = ${i + 1}`)

/** A folder of made-up repos in every state the tab tells apart. */
export function makeRepos(parent = tmpdir()): { folder: string; remotes: string } {
  const folder = realpathSync(mkdtempSync(path.join(parent, 'glidebox git ')))
  const remotes = realpathSync(mkdtempSync(path.join(tmpdir(), 'glidebox-remotes-')))
  const make = (name: string, remote = true): string => {
    const repo = path.join(folder, name)
    mkdirSync(path.join(repo, 'src'), { recursive: true })
    git(repo, 'init', '-q', '-b', 'main')
    git(repo, 'config', 'user.name', 'Robin')
    git(repo, 'config', 'user.email', 'robin@example.com')
    writeFileSync(path.join(repo, 'src', 'menu.ts'), `${LINES.join('\n')}\n`)
    writeFileSync(path.join(repo, 'old-notes.md'), 'Old notes\n')
    git(repo, 'add', '-A')
    git(repo, 'commit', '-qm', 'Start the project')
    if (remote) {
      const there = path.join(remotes, `${name}.git`)
      git(folder, 'init', '-q', '--bare', '-b', 'main', there)
      git(repo, 'remote', 'add', 'origin', there)
      git(repo, 'push', '-q', '-u', 'origin', 'main')
    }
    return repo
  }
  const garden = make('garden-planner')
  writeFileSync(path.join(garden, 'src', 'beds.ts'), 'export const beds = 4\n')
  git(garden, 'add', '-A')
  git(garden, 'commit', '-qm', 'Count the beds')
  const changed = [...LINES]
  changed[2] = 'const line3 = "three"'
  changed.splice(20, 0, 'const added = true', 'const alsoAdded = true')
  writeFileSync(path.join(garden, 'src', 'menu.ts'), `${changed.join('\n')}\n`)
  writeFileSync(path.join(garden, 'src', 'seeds.ts'), 'export const seeds = []\n')
  rmSync(path.join(garden, 'old-notes.md'))

  const recipes = make('recipe-box', false)
  writeFileSync(path.join(recipes, 'soup.md'), 'Soup\n')

  const behind = make('bird-log')
  writeFileSync(path.join(behind, 'birds.md'), 'A heron\n')
  git(behind, 'add', '-A')
  git(behind, 'commit', '-qm', 'Saw a heron')
  git(behind, 'push', '-q')
  git(behind, 'reset', '-q', '--hard', 'HEAD~1')

  make('trail-maps')
  return { folder, remotes }
}

/** Plays GitHub for the two things the tab asks of gh: what is there, and a new private repo. */
export function makeGh(programs: string, remotes: string): void {
  const now = new Date().toISOString()
  const hub = {
    data: {
      viewer: {
        login: 'robin',
        repositories: {
          nodes: [
            {
              nameWithOwner: 'robin/tide-clock',
              name: 'tide-clock',
              url: 'https://github.com/robin/tide-clock',
              isArchived: false,
              vulnerabilityAlerts: { totalCount: 0, nodes: [] },
              pullRequests: {
                nodes: [
                  {
                    number: 4,
                    title: 'Add spring tides',
                    url: 'https://github.com/robin/tide-clock/pull/4',
                    createdAt: now,
                    isDraft: false,
                    headRefName: 'spring',
                    author: { login: 'sam' },
                    statusCheckRollup: { state: 'SUCCESS' }
                  }
                ]
              },
              defaultBranchRef: null
            },
            {
              nameWithOwner: 'robin/old-blog',
              name: 'old-blog',
              url: 'https://github.com/robin/old-blog',
              isArchived: false,
              vulnerabilityAlerts: { totalCount: 0, nodes: [] },
              pullRequests: { nodes: [] },
              defaultBranchRef: null
            }
          ]
        }
      },
      search: { nodes: [{ url: 'https://github.com/robin/tide-clock/pull/4' }] }
    }
  }
  writeFileSync(path.join(programs, 'hub.json'), JSON.stringify(hub))
  writeFileSync(
    path.join(programs, 'gh'),
    `#!/bin/sh
case "$1 $2" in
  "api graphql") cat '${programs}/hub.json' ;;
  "repo create")
    git init -q --bare -b main '${remotes}'/"$3.git" &&
    git remote add origin '${remotes}'/"$3.git" && git push -q -u origin HEAD ;;
  *) echo "not here" >&2; exit 1 ;;
esac
`,
    { mode: 0o755 }
  )
}
