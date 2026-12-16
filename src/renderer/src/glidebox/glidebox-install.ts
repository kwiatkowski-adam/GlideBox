import { buildGlideboxCss, type GlideboxSnapshot } from '../../../shared/glidebox/glidebox-config'
import { useAppStore } from '@/store/index'
import { followAgentNeeds } from './agent-attention'
import { useGlideboxStore } from './glidebox-store'

const STYLE_ID = 'glidebox-style'
// Why cached: the file arrives over IPC after first paint, which would flash the stock look on every launch.
const CACHE_KEY = 'glidebox.lastSnapshot'

function paint(snapshot: GlideboxSnapshot): void {
  const root = document.documentElement
  for (const name of root.getAttributeNames()) {
    if (name.startsWith('data-gb-')) {
      root.removeAttribute(name)
    }
  }
  for (const [key, value] of Object.entries(snapshot.config.options)) {
    root.setAttribute(`data-gb-${key.replace('.', '-').toLowerCase()}`, String(value))
  }
  let style = document.getElementById(STYLE_ID)
  if (!style) {
    style = document.createElement('style')
    style.id = STYLE_ID
    document.head.append(style)
  }
  style.textContent = buildGlideboxCss(snapshot.config)
}

/** Pushes the Orca look settings the file pins, once per change so they can still be tried out in Settings. */
function pinOrcaSettings(orca: Record<string, unknown>): void {
  const current = useAppStore.getState().settings as Record<string, unknown> | null
  const changed = Object.entries(orca).filter(
    ([name, value]) => JSON.stringify(current?.[name]) !== JSON.stringify(value)
  )
  if (current && changed.length > 0) {
    void useAppStore.getState().updateSettings(Object.fromEntries(changed))
  }
}

export function applyGlideboxSnapshot(snapshot: GlideboxSnapshot): void {
  // Painted first: the file editor reads its colours from the document when the store changes.
  paint(snapshot)
  useGlideboxStore.setState(snapshot)
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(snapshot))
  } catch {
    // Only the next launch's first frame depends on this.
  }
}

/** Follows the settings file. `pinsOrcaSettings` is for the one window that writes Orca's settings. */
export function installGlidebox({ pinsOrcaSettings }: { pinsOrcaSettings: boolean }): () => void {
  try {
    const cached = localStorage.getItem(CACHE_KEY)
    if (cached) {
      applyGlideboxSnapshot(JSON.parse(cached) as GlideboxSnapshot)
    }
  } catch {
    localStorage.removeItem(CACHE_KEY)
  }
  const stopAgentNeeds = followAgentNeeds()
  const api = window.api?.glidebox
  if (!api) {
    return stopAgentNeeds
  }
  let pinned: Record<string, unknown> | null = null
  const pin = (): void => {
    if (pinned && useAppStore.getState().settings) {
      pinOrcaSettings(pinned)
      pinned = null
    }
  }
  const follow = (snapshot: GlideboxSnapshot): void => {
    applyGlideboxSnapshot(snapshot)
    if (pinsOrcaSettings) {
      pinned = snapshot.config.orca
      pin()
    }
  }
  // Orca's own settings load after this file does on a cold start.
  const stopWaiting = useAppStore.subscribe(() => {
    if (pinned) {
      pin()
    }
  })
  const stopFollowing = api.onChanged(follow)
  void api.get().then(follow)
  return () => {
    stopWaiting()
    stopFollowing()
    stopAgentNeeds()
  }
}

export async function changeGlidebox(changes: Record<string, unknown>): Promise<void> {
  const snapshot = await window.api.glidebox?.patch(changes)
  if (snapshot) {
    applyGlideboxSnapshot(snapshot)
  }
}
