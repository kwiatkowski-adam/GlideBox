import type { KeybindingDefinition } from '../keybindings/types'
import { SPLIT_DIRECTIONS, type SplitDirection } from './split-layout'

export const SPLIT_COMMANDS = {
  focus: { title: 'Focus split', mac: 'Cmd+Ctrl+' },
  moveTab: { title: 'Move tab to split', mac: 'Cmd+Ctrl+Shift+' },
  swap: { title: 'Swap with split', mac: 'Ctrl+Alt+Shift+' },
  resize: { title: 'Move divider', mac: 'Ctrl+Alt+' },
  newTerminal: { title: 'New terminal in split', mac: null },
  newBrowser: { title: 'New browser in split', mac: null },
  newMarkdown: { title: 'New markdown file in split', mac: null },
  newFiles: { title: 'New file browser in split', mac: null },
  newGit: { title: 'New Git tab in split', mac: null },
  newBrain: { title: 'New Brain tab in split', mac: null }
} as const
export type SplitCommand = keyof typeof SPLIT_COMMANDS

export type SplitActionId =
  | 'split.left'
  | 'split.up'
  | 'split.equalize'
  | 'split.panesToSplits'
  | 'split.turnInto'
  | `split.${SplitCommand}.${SplitDirection}`

const ARROW: Record<SplitDirection, string> = {
  left: 'ArrowLeft',
  right: 'ArrowRight',
  up: 'ArrowUp',
  down: 'ArrowDown'
}

// Why scope tabs: focused browser pages hand every tab-scope shortcut back to the app.
function define(id: SplitActionId, title: string, mac: string | null): KeybindingDefinition {
  return {
    id,
    title,
    group: 'Splits',
    scope: 'tabs',
    searchKeywords: ['shortcut', 'split', 'pane', 'layout', ...title.toLowerCase().split(' ')],
    allowInTextField: 'non-default-chords',
    defaultBindings: { darwin: mac ? [mac] : [], linux: [], win32: [] }
  }
}

export const SPLIT_KEYBINDING_DEFINITIONS: readonly KeybindingDefinition[] = [
  define('split.left', 'Split left', 'Cmd+Alt+Shift+ArrowLeft'),
  define('split.up', 'Split up', 'Cmd+Alt+Shift+ArrowUp'),
  define('split.equalize', 'Make all splits the same size', 'Cmd+Ctrl+Equal'),
  define('split.turnInto', 'Turn split into another type', 'Cmd+Ctrl+T'),
  define('split.panesToSplits', 'Turn terminal panes into splits', null),
  ...(Object.keys(SPLIT_COMMANDS) as SplitCommand[]).flatMap((command) =>
    SPLIT_DIRECTIONS.map((direction) => {
      const { title, mac } = SPLIT_COMMANDS[command]
      return define(
        `split.${command}.${direction}`,
        `${title} ${direction}`,
        mac && `${mac}${ARROW[direction]}`
      )
    })
  )
]
