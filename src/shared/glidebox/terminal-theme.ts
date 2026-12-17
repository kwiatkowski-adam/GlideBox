import { DEFAULT_TERMINAL_THEMES } from '../terminal-themes/defaults'
import type { TerminalThemeMap } from '../terminal-themes/types'

/** The dark terminal of a new install: the app's panel black, so a terminal sits flush with every other tab. */
export const GLIDEBOX_TERMINAL_THEMES: TerminalThemeMap = {
  'GlideBox Dark': {
    ...DEFAULT_TERMINAL_THEMES['Ghostty Default Style Dark'],
    background: '#0e0e0d',
    foreground: '#f4f3f3',
    cursor: '#f4f3f3',
    cursorAccent: '#0e0e0d',
    selectionBackground: '#4a4845'
  }
}
