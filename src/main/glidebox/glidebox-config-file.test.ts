import { lstatSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, vi } from 'vitest'
import { GlideboxConfigFile } from './glidebox-config-file'

vi.mock('electron', () => ({ app: {}, BrowserWindow: {}, ipcMain: {}, nativeImage: {}, shell: {} }))

test('a settings file that is a link stays one, and keeps keys it does not know', () => {
  const folder = mkdtempSync(join(tmpdir(), 'glidebox-config-'))
  const [real, link] = [join(folder, 'dotfile.json'), join(folder, 'glidebox.json')]
  writeFileSync(real, '{ "mine": 1 }')
  symlinkSync(real, link)
  new GlideboxConfigFile(link).patch({ 'git.refresh': 30 })
  expect(lstatSync(link).isSymbolicLink()).toBe(true)
  expect(JSON.parse(readFileSync(real, 'utf8'))).toEqual({ mine: 1, 'git.refresh': 30 })
})
