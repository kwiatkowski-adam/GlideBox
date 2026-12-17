import { app, ipcMain, nativeImage } from 'electron'
import { mkdtemp, open, readFile, rm, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, extname, isAbsolute, join } from 'node:path'
import { runProcess } from '@orca/process-host'
import type { FileThumbnail } from '../../shared/glidebox/file-browser'

const FULL_SIZE = 1600
const THUMBNAIL_SIZE = 640
const ICON = { width: 32, height: 32 }
const MAX_WAIT_MS = 5000
const AT_ONCE = 4
const MAX_KEPT = 400
const MAX_KEPT_SIZE = 48 * 1024 * 1024
const TEXT_BYTES = 3000
// Text inside, but a picture to anyone who opens them.
const DRAWN = new Set(['.svg', '.pdf', '.rtf', '.eps', '.ai'])
const TIMED = new Set(['.mp4', '.mov', '.m4v', '.mkv', '.webm', '.avi', '.mp3', '.m4a', '.wav'])

/** Whether macOS has a picture of the content; without one it answers with the file's icon. */
async function hasPicture(path: string): Promise<boolean> {
  const thumbnail = await nativeImage.createThumbnailFromPath(path, { width: 256, height: 256 })
  if (thumbnail.isEmpty()) {
    return false
  }
  const shown = thumbnail.resize(ICON).toBitmap()
  const icon = (await app.getFileIcon(path, { size: 'normal' })).resize(ICON).toBitmap()
  if (icon.length !== shown.length) {
    return true
  }
  const difference = icon.reduce((sum, value, i) => sum + Math.abs(value - shown[i]), 0)
  return difference / icon.length >= 24
}

/** Why not Electron's own thumbnail: it squeezes every picture into a square. */
async function draw(path: string, size: number): Promise<string> {
  const folder = await mkdtemp(join(tmpdir(), 'glidebox-look-'))
  try {
    // A file it cannot draw makes it wait forever.
    await runProcess({
      program: '/usr/bin/qlmanage',
      args: ['-t', '-s', `${size}`, '-o', folder, path],
      timeoutMs: MAX_WAIT_MS
    })
    const picture = await readFile(join(folder, `${basename(path)}.png`))
    return `data:image/png;base64,${picture.toString('base64')}`
  } finally {
    await rm(folder, { recursive: true, force: true })
  }
}

let running = 0
const waiting: (() => void)[] = []

/** A gallery asks for every picture at once; only a few programs may draw at the same time. */
async function inTurn<T>(work: () => Promise<T>): Promise<T> {
  if (running >= AT_ONCE) {
    // Whoever is done hands over its place, so nobody can slip in between.
    await new Promise<void>((resolve) => waiting.push(resolve))
  } else {
    running += 1
  }
  try {
    return await work()
  } finally {
    const next = waiting.shift()
    if (next) {
      next()
    } else {
      running -= 1
    }
  }
}

async function lookAt(path: unknown, size: number): Promise<string | null> {
  if (process.platform !== 'darwin' || typeof path !== 'string' || !isAbsolute(path)) {
    return null
  }
  try {
    if (!(await stat(path)).isFile()) {
      return null
    }
    return await inTurn(async () => ((await hasPicture(path)) ? await draw(path, size) : null))
  } catch {
    return null
  }
}

/** The start of a text file; null when it is anything else. */
async function textStart(path: string): Promise<string | null> {
  const file = await open(path, 'r')
  try {
    const { buffer, bytesRead } = await file.read(Buffer.alloc(TEXT_BYTES), 0, TEXT_BYTES, 0)
    const bytes = buffer.subarray(0, bytesRead)
    // `stream` forgives a letter cut in half at the end.
    return bytes.includes(0)
      ? null
      : new TextDecoder('utf-8', { fatal: true }).decode(bytes, { stream: true })
  } catch {
    return null
  } finally {
    await file.close()
  }
}

/** A video's length as macOS indexed it; undefined where it has not. */
async function seconds(path: string): Promise<number | undefined> {
  const { stdout } = await runProcess({
    program: '/usr/bin/mdls',
    args: ['-raw', '-name', 'kMDItemDurationSeconds', path],
    timeoutMs: MAX_WAIT_MS
  })
  return Number.parseFloat(String(stdout)) || undefined
}

const kept = new Map<string, { made: Promise<FileThumbnail | null>; size: number }>()

async function makeThumbnail(path: string): Promise<FileThumbnail | null> {
  const end = extname(path).toLowerCase()
  const text = DRAWN.has(end) ? null : await textStart(path)
  if (text !== null) {
    return { text }
  }
  const [picture, length] = await Promise.all([
    lookAt(path, THUMBNAIL_SIZE),
    TIMED.has(end) ? inTurn(() => seconds(path)).catch(() => undefined) : undefined
  ])
  return picture ? { picture, ...(length ? { seconds: length } : {}) } : null
}

async function thumbnail(path: unknown): Promise<FileThumbnail | null> {
  if (typeof path !== 'string' || !isAbsolute(path)) {
    return null
  }
  const found = await stat(path).catch(() => null)
  if (!found?.isFile()) {
    return null
  }
  const key = `${path}\0${found.mtimeMs}`
  const one = kept.get(key) ?? { made: makeThumbnail(path).catch(() => null), size: 0 }
  kept.delete(key)
  kept.set(key, one)
  const made = await one.made
  one.size = made && 'picture' in made ? made.picture.length : 0
  let total = 0
  // The newest ones stay, as far as there is room.
  for (const [name, { size }] of [...kept].toReversed()) {
    total += size
    if (total > MAX_KEPT_SIZE) {
      kept.delete(name)
    }
  }
  if (kept.size > MAX_KEPT) {
    kept.delete(kept.keys().next().value ?? key)
  }
  return made
}

/** macOS's own picture of a file it can show and Chromium cannot: PSD, Office, Keynote, fonts, ProRes. */
export function registerQuickLook(): void {
  ipcMain.handle('glidebox:quickLook', (_event, path: unknown) => lookAt(path, FULL_SIZE))
  ipcMain.handle('glidebox:files:thumbnail', (_event, path: unknown) => thumbnail(path))
}
