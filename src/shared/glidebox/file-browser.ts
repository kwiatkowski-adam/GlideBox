// The file browser is a terminal tab whose shell is GlideBox's copy of superfile (glidebox/spf). Saving,
// restoring, splitting and dragging it are therefore the terminal's own. See glidebox/FILES.md.

const SHELL = 'glidebox-files'

/** OSC number superfile reports with. */
export const FILE_BROWSER_OSC = 7717

export type FileBrowserEvent = {
  /** focus: the highlight moved. The others are keys pressed on it. */
  event: 'focus' | 'open' | 'menu' | 'preview'
  folder: string
  path?: string
  directory?: boolean
  /** Files marked in superfile's select mode. */
  selected?: string[]
  /** Terminal cell of the highlighted item. */
  row: number
  column: number
}

/** What a file browser tab saves as its shell; `path` is the folder, or the file to highlight. */
export const fileBrowserShell = (path?: string): string => (path ? `${SHELL}:${path}` : SHELL)

export const isFileBrowserShell = (shell: string | null | undefined): boolean =>
  shell === SHELL || shell?.startsWith(`${SHELL}:`) === true

export const fileBrowserStartPath = (shell: string): string | null =>
  shell.slice(SHELL.length + 1) || null

function base64(text: string): string {
  return btoa(String.fromCharCode(...new TextEncoder().encode(text)))
}

/** Typed into superfile as a paste, which it takes as a message instead of text. */
export const goToMessage = (path: string): string => `\x1b[200~glidebox:go:${base64(path)}\x1b[201~`
/** Asks for the highlight again, for a window that just connected. */
export const REPORT_AGAIN_MESSAGE = '\x1b[200~glidebox:state\x1b[201~'

const EVENTS: readonly string[] = ['focus', 'open', 'menu', 'preview']

const isEvent = (value: Partial<FileBrowserEvent>): value is FileBrowserEvent =>
  EVENTS.includes(value.event ?? '') &&
  typeof value.folder === 'string' &&
  (value.path === undefined || typeof value.path === 'string') &&
  (value.selected === undefined ||
    (Array.isArray(value.selected) && value.selected.every((path) => typeof path === 'string')))

export function parseFileBrowserEvent(data: string): FileBrowserEvent | null {
  try {
    const bytes = Uint8Array.from(atob(data), (char) => char.charCodeAt(0))
    const value: Partial<FileBrowserEvent> = JSON.parse(new TextDecoder().decode(bytes))
    return isEvent(value) ? value : null
  } catch {
    return null
  }
}

/** A folder and the ones above it, outermost first, for the clickable path. */
export function pathSteps(folder: string): { name: string; path: string }[] {
  const names = folder.split('/').filter(Boolean)
  return [
    { name: '/', path: '/' },
    ...names.map((name, i) => ({ name, path: `/${names.slice(0, i + 1).join('/')}` }))
  ]
}

/** Paths as text for an agent's prompt; quoted where a space would cut them short. */
export const pathsForPrompt = (paths: readonly string[]): string =>
  paths.map((path) => (/\s/.test(path) ? JSON.stringify(path) : path)).join(' ')
