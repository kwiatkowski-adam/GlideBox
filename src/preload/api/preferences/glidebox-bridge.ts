import { ipcRenderer } from 'electron'
import { subscribeToIpc } from '../subscribe-to-ipc'
import type { GlideboxSnapshot } from '../../../shared/glidebox/glidebox-config'

export const glideboxApi = {
  get: (): Promise<GlideboxSnapshot> => ipcRenderer.invoke('glidebox:get'),
  patch: (changes: Record<string, unknown>): Promise<GlideboxSnapshot> =>
    ipcRenderer.invoke('glidebox:patch', changes),
  /** A picture of a file the app has no viewer for, as a data URL; null when macOS has none. */
  quickLook: (path: string): Promise<string | null> =>
    ipcRenderer.invoke('glidebox:quickLook', path),
  reveal: (): Promise<void> => ipcRenderer.invoke('glidebox:reveal'),
  onChanged: (callback: (snapshot: GlideboxSnapshot) => void): (() => void) =>
    subscribeToIpc('glidebox:changed', (_event, snapshot: GlideboxSnapshot) => callback(snapshot))
}

export type GlideboxApi = typeof glideboxApi
