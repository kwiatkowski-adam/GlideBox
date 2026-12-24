// What the Brain tab can ask, and the one event that tells it to ask again.
import { BrowserWindow, ipcMain, shell } from 'electron'
import { existsSync, mkdirSync, watch } from 'node:fs'
import { isAbsolute } from 'node:path'
import type {
  BrainItemKind,
  BrainNoteDraft,
  BrainOverview
} from '../../../shared/glidebox/brain/brain-types'
import { appBrain } from './brain'
import { brainChanges } from './brain-history'
import { brainSetting } from './brain-settings'
import { brainStats, brainUses } from './brain-uses'

const PREFIX = 'glidebox:brain'

function folder(value: unknown): string {
  if (typeof value !== 'string' || !isAbsolute(value)) {
    throw new Error('A full path is needed.')
  }
  return value
}

function text(value: unknown): string {
  if (typeof value !== 'string' || !value.trim()) {
    throw new Error('A name is needed.')
  }
  return value
}

const optional = (value: unknown): string | undefined =>
  typeof value === 'string' && value ? value : undefined

async function overview(cwd: string): Promise<BrainOverview> {
  const brain = appBrain()
  const items: Record<BrainItemKind, number> = { skill: 0, note: 0, memory: 0, doc: 0 }
  for (const item of await brain.items(cwd)) {
    items[item.kind]++
  }
  return {
    on: brainSetting('brain.on'),
    home: brain.home,
    items,
    review: brain.notes.waiting().length,
    projects: brain.notes.projects()
  }
}

/** Tells every window when notes or uses change, whoever changed them. */
function watchBrain(): void {
  const { home } = appBrain()
  mkdirSync(home, { recursive: true, mode: 0o700 })
  let timer: NodeJS.Timeout | undefined
  const watcher = watch(home, { recursive: true, persistent: false }, (_event, name) => {
    if (name?.toString().startsWith('.cache')) {
      return
    }
    clearTimeout(timer)
    timer = setTimeout(() => {
      for (const window of BrowserWindow.getAllWindows()) {
        if (!window.isDestroyed() && !window.webContents.isDestroyed()) {
          window.webContents.send(`${PREFIX}:changed`)
        }
      }
    }, 150)
  })
  watcher.on('error', (error) => console.warn('[glidebox] Brain watch stopped', error))
}

export function registerBrain(): void {
  let watching = false
  const handle = (name: string, answer: (...args: unknown[]) => unknown): void =>
    ipcMain.handle(`${PREFIX}:${name}`, async (_event, ...args: unknown[]) => {
      if (!watching) {
        // From the first question on, so an app that never opens the tab pays nothing.
        watching = true
        watchBrain()
      }
      return answer(...args)
    })
  const notes = () => appBrain().notes

  handle('overview', (cwd) => overview(folder(cwd)))
  handle('items', (cwd) => appBrain().items(folder(cwd)))
  handle('search', (cwd, query) => appBrain().search(folder(cwd), String(query), 40))
  handle('read', (cwd, ref) => appBrain().read(folder(cwd), text(ref)))
  handle('note', (id) => notes().get(text(id)))
  handle('save', async (cwd, draft, update) => {
    const brain = appBrain()
    const note = brain.notes.save(
      brain.place(folder(cwd)),
      { ...(draft as BrainNoteDraft), by: 'you' },
      optional(update)
    )
    await brain.refresh(folder(cwd), true)
    return note
  })
  handle('remove', (id) => notes().remove(text(id)))
  handle('confirm', (id) => notes().confirm(text(id)))
  handle('waiting', () => notes().waiting())
  handle('decide', (id, decision) => {
    if (decision !== 'accept' && decision !== 'share' && decision !== 'decline') {
      throw new Error('That is not a decision.')
    }
    return notes().decide(text(id), decision)
  })
  handle('history', (id) => brainChanges(appBrain().home, 200, optional(id)))
  handle('undo', (change) => notes().undo(text(change)))
  handle('check', (cwd) => appBrain().check(folder(cwd)))
  handle('graph', (cwd) => appBrain().graph(folder(cwd)))
  handle('uses', (session) =>
    brainUses(appBrain().home, { session: optional(session), limit: 500 })
  )
  handle('stats', (cwd) => {
    const brain = appBrain()
    return brainStats(brain.home, brain.place(folder(cwd)).project)
  })
  handle('reveal', (id) => {
    const wanted = optional(id)
    const path = wanted ? notes().path(wanted) : appBrain().home
    shell.showItemInFolder(existsSync(path) ? path : appBrain().home)
  })
}
