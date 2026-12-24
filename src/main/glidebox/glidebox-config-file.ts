import { BrowserWindow, ipcMain, shell } from 'electron'
import {
  existsSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  watch,
  writeFileSync
} from 'node:fs'
import { homedir } from 'node:os'
import { basename, dirname, join } from 'node:path'
import { registerBrain } from './brain/brain-ipc'
import { registerFileBrowser } from './file-browser-ipc'
import { registerGitTab } from './git-ipc'
import { registerQuickLook } from './quick-look'
import {
  EMPTY_GLIDEBOX_CONFIG,
  glideboxJsonSchema,
  parseGlideboxConfig,
  type GlideboxSnapshot
} from '../../shared/glidebox/glidebox-config'

const SCHEMA_FILE = 'glidebox.schema.json'

function readRaw(path: string): Record<string, unknown> {
  const text = existsSync(path) ? readFileSync(path, 'utf8').replace(/^﻿/, '') : ''
  return text.trim() === '' ? {} : JSON.parse(text)
}

/** Replaces the file in one step, so a reader never sees half of it. */
function writeJson(path: string, value: unknown): void {
  mkdirSync(dirname(path), { recursive: true })
  // Dotfiles are often links to a folder elsewhere; the link stays one.
  const file = existsSync(path) ? realpathSync(path) : path
  const draft = `${file}.${process.pid}.tmp`
  writeFileSync(draft, `${JSON.stringify(value, null, 2)}\n`)
  renameSync(draft, file)
}

export class GlideboxConfigFile {
  private last: GlideboxSnapshot

  constructor(readonly path: string) {
    this.last = { path, config: EMPTY_GLIDEBOX_CONFIG, problems: [] }
    this.read()
  }

  /** A file that can't be read keeps the last good look and says why. */
  read(): GlideboxSnapshot {
    try {
      this.last = { path: this.path, ...parseGlideboxConfig(readRaw(this.path)) }
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error)
      this.last = { ...this.last, problems: [`The file cannot be read: ${reason}`] }
    }
    return this.last
  }

  /** Changes the given keys and keeps every other key as written; null removes a key. */
  patch(changes: Record<string, unknown>): GlideboxSnapshot {
    // Throws on a broken file, so a hand edit in progress is never overwritten.
    const raw = readRaw(this.path)
    for (const [key, value] of Object.entries(changes)) {
      if (value === null) {
        delete raw[key]
      } else {
        raw[key] = value
      }
    }
    writeJson(this.path, raw)
    return this.read()
  }

  ensure(): void {
    if (!existsSync(this.path)) {
      writeJson(this.path, { $schema: `./${SCHEMA_FILE}` })
    }
    writeJson(join(dirname(this.path), SCHEMA_FILE), glideboxJsonSchema())
  }

  /** Watches the folder, since editors save by replacing the file. */
  watch(onChange: (snapshot: GlideboxSnapshot) => void): () => void {
    let timer: NodeJS.Timeout | undefined
    const watcher = watch(dirname(this.path), (_event, name) => {
      if (name !== null && name !== basename(this.path)) {
        return
      }
      clearTimeout(timer)
      timer = setTimeout(() => onChange(this.read()), 40)
    })
    watcher.on('error', (error) => console.warn('[glidebox] settings watch stopped', error))
    return () => {
      clearTimeout(timer)
      watcher.close()
    }
  }
}

export function registerGlideboxConfig(): () => void {
  registerQuickLook()
  registerFileBrowser()
  registerGitTab()
  registerBrain()
  const file = new GlideboxConfigFile(join(homedir(), '.glidebox', 'glidebox.json'))
  const publish = (snapshot: GlideboxSnapshot): GlideboxSnapshot => {
    for (const window of BrowserWindow.getAllWindows()) {
      if (!window.isDestroyed() && !window.webContents.isDestroyed()) {
        window.webContents.send('glidebox:changed', snapshot)
      }
    }
    return snapshot
  }
  ipcMain.handle('glidebox:get', () => file.read())
  ipcMain.handle('glidebox:patch', (_event, changes: Record<string, unknown>) =>
    publish(file.patch(changes))
  )
  ipcMain.handle('glidebox:reveal', () => {
    file.ensure()
    shell.showItemInFolder(file.path)
  })
  try {
    file.ensure()
    return file.watch(publish)
  } catch (error) {
    console.warn('[glidebox] settings file is not available', error)
    return () => {}
  }
}
