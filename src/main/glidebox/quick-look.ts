import { app, ipcMain, nativeImage } from 'electron'
import { mkdtemp, readFile, rm, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, isAbsolute, join } from 'node:path'
import { runProcess } from '@orca/process-host'

const SIZE = 1600
const ICON = { width: 32, height: 32 }
const MAX_WAIT_MS = 5000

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
async function draw(path: string): Promise<string> {
  const folder = await mkdtemp(join(tmpdir(), 'glidebox-look-'))
  try {
    // A file it cannot draw makes it wait forever.
    await runProcess({
      program: '/usr/bin/qlmanage',
      args: ['-t', '-s', `${SIZE}`, '-o', folder, path],
      timeoutMs: MAX_WAIT_MS
    })
    const picture = await readFile(join(folder, `${basename(path)}.png`))
    return `data:image/png;base64,${picture.toString('base64')}`
  } finally {
    await rm(folder, { recursive: true, force: true })
  }
}

/** macOS's own picture of a file it can show and Chromium cannot: PSD, Office, Keynote, fonts, ProRes. */
export function registerQuickLook(): void {
  ipcMain.handle('glidebox:quickLook', async (_event, path: unknown): Promise<string | null> => {
    if (process.platform !== 'darwin' || typeof path !== 'string' || !isAbsolute(path)) {
      return null
    }
    try {
      return (await stat(path)).isFile() && (await hasPicture(path)) ? await draw(path) : null
    } catch {
      return null
    }
  })
}
