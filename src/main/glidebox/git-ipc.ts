import { ipcMain } from 'electron'
import { isAbsolute } from 'node:path'
import type { DiffRequest, GitAction, Hub } from '../../shared/glidebox/git-tab'
import { act, clone, undoLabel } from './git-actions'
import { askHub } from './git-hub'
import { details, diff, findRepos, summaries } from './git-repos'

function full(path: unknown): string {
  if (typeof path !== 'string' || !isAbsolute(path)) {
    throw new Error('A full path is needed.')
  }
  return path
}
const fullPaths = (paths: unknown): string[] =>
  (Array.isArray(paths) ? paths : []).filter((path) => typeof path === 'string' && isAbsolute(path))

const HUB_MS = 55_000
let hub: { at: number; answer: Promise<Hub> } | null = null

export function registerGitTab(): void {
  ipcMain.handle('glidebox:git:repos', async (_event, projects: unknown, folders: unknown) =>
    summaries(await findRepos(fullPaths(projects), fullPaths(folders)))
  )
  /** One answer a minute for all windows and tabs; `now` asks again at once. */
  ipcMain.handle('glidebox:git:hub', (_event, now: unknown) => {
    if (!hub || now === true || Date.now() - hub.at > HUB_MS) {
      hub = { at: Date.now(), answer: askHub() }
    }
    return hub.answer
  })
  ipcMain.handle('glidebox:git:details', async (_event, repo: unknown) => {
    const path = full(repo)
    return { ...(await details(path)), undo: undoLabel(path) }
  })
  ipcMain.handle('glidebox:git:diff', (_event, repo: unknown, request: DiffRequest) => {
    if (request.of === 'commit' && !/^[0-9a-f]{40,64}$/.test(request.oid)) {
      throw new Error('That is not a commit.')
    }
    return diff(full(repo), request)
  })
  ipcMain.handle('glidebox:git:act', (_event, repo: unknown, action: GitAction) =>
    act(full(repo), action)
  )
  ipcMain.handle('glidebox:git:clone', (_event, slug: unknown, parent: unknown) =>
    clone(String(slug), full(parent))
  )
}
