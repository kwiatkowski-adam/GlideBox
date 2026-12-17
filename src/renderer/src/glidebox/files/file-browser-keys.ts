import type { FileView } from '../../../../shared/glidebox/file-browser'

export type FileCommand =
  | 'up'
  | 'down'
  | 'left'
  | 'right'
  | 'pageUp'
  | 'pageDown'
  | 'first'
  | 'last'
  | 'open'
  | 'parent'
  | 'enclosing'
  | 'back'
  | 'forward'
  | 'menu'
  | 'search'
  | 'preview'
  | 'hidden'
  | 'places'
  | 'options'
  | 'reverse'
  | 'list'
  | 'columns'
  | 'gallery'
  | 'select'
  | 'selectAll'
  | 'cancel'
  | 'newFile'
  | 'newFolder'
  | 'rename'
  | 'copy'
  | 'cut'
  | 'paste'
  | 'trash'
  | 'copyPath'
  | 'copyFolderPath'
  | 'pin'
  | 'keys'

type Key = { command: FileCommand; keys: readonly string[]; show: readonly string[]; label: string }

/** superfile's keys, plus the macOS ones for the same things. `show` is how the list of keys writes them. */
export const FILE_KEYS: readonly { group: string; keys: readonly Key[] }[] = [
  {
    group: 'Move',
    keys: [
      { command: 'up', keys: ['ArrowUp', 'k'], show: ['↑', 'k'], label: 'Up' },
      { command: 'down', keys: ['ArrowDown', 'j'], show: ['↓', 'j'], label: 'Down' },
      {
        command: 'open',
        keys: ['Enter', 'Cmd+ArrowDown'],
        show: ['↵', '→', 'l'],
        label: 'Into a folder, or open the file'
      },
      {
        command: 'parent',
        keys: ['Backspace', 'Cmd+ArrowUp'],
        show: ['⌫', '←', 'h'],
        label: 'Back to the folder above'
      },
      {
        command: 'enclosing',
        keys: ['Cmd+Enter'],
        show: ['⌘↵'],
        label: 'To the folder a found file is in'
      },
      {
        command: 'left',
        keys: ['ArrowLeft', 'h'],
        show: ['←'],
        label: 'In Gallery: one tile left'
      },
      {
        command: 'right',
        keys: ['ArrowRight', 'l'],
        show: ['→'],
        label: 'In Gallery: one tile right'
      },
      { command: 'pageUp', keys: ['PageUp'], show: ['Page up'], label: 'A page up' },
      { command: 'pageDown', keys: ['PageDown'], show: ['Page down'], label: 'A page down' },
      { command: 'first', keys: ['Home'], show: ['Home'], label: 'First' },
      { command: 'last', keys: ['End'], show: ['End'], label: 'Last' }
    ]
  },
  {
    group: 'Files',
    keys: [
      {
        command: 'menu',
        keys: [' '],
        show: ['Space'],
        label: 'Preview, refer to agent, Finder, terminal'
      },
      {
        command: 'newFile',
        keys: ['Ctrl+n'],
        show: ['⌃N'],
        label: 'New file; end with / for a folder'
      },
      { command: 'newFolder', keys: ['Ctrl+N'], show: ['⌃⇧N'], label: 'New folder' },
      { command: 'rename', keys: ['Ctrl+r', 'F2'], show: ['⌃R'], label: 'Rename' },
      { command: 'copy', keys: ['Ctrl+c', 'Cmd+c'], show: ['⌃C', '⌘C'], label: 'Copy' },
      { command: 'cut', keys: ['Ctrl+x', 'Cmd+x'], show: ['⌃X', '⌘X'], label: 'Cut' },
      { command: 'paste', keys: ['Ctrl+v', 'Cmd+v'], show: ['⌃V', '⌘V'], label: 'Paste' },
      {
        command: 'trash',
        keys: ['Ctrl+d', 'Delete', 'Cmd+Backspace'],
        show: ['⌃D', '⌘⌫'],
        label: 'Move to the Trash'
      },
      { command: 'copyPath', keys: ['Ctrl+p'], show: ['⌃P'], label: 'Copy the path' },
      { command: 'copyFolderPath', keys: ['c'], show: ['c'], label: "Copy this folder's path" }
    ]
  },
  {
    group: 'Select several',
    keys: [
      { command: 'select', keys: ['v'], show: ['v'], label: 'Select mode: Enter marks files' },
      { command: 'selectAll', keys: ['A', 'Cmd+a'], show: ['A', '⌘A'], label: 'Select all' },
      { command: 'cancel', keys: ['Escape'], show: ['Esc'], label: 'Clear the selection or search' }
    ]
  },
  {
    group: 'View',
    keys: [
      { command: 'list', keys: ['1'], show: ['1'], label: 'List' },
      { command: 'columns', keys: ['2'], show: ['2'], label: 'Columns' },
      { command: 'gallery', keys: ['3'], show: ['3'], label: 'Gallery' },
      {
        command: 'search',
        keys: ['/', 'Cmd+f'],
        show: ['/'],
        label: 'Search here and in the folders below'
      },
      { command: 'preview', keys: ['f'], show: ['f'], label: 'Preview on or off' },
      { command: 'hidden', keys: ['.'], show: ['.'], label: 'Hidden files on or off' },
      { command: 'places', keys: ['s'], show: ['s'], label: 'Places on or off' },
      { command: 'options', keys: ['o'], show: ['o'], label: 'Sort and view options' },
      { command: 'reverse', keys: ['R'], show: ['R'], label: 'Turn the order around' },
      { command: 'pin', keys: ['P'], show: ['P'], label: 'Pin or unpin the folder' },
      { command: 'keys', keys: ['?'], show: ['?'], label: 'These keys' }
    ]
  }
]

const COMMAND_BY_KEY = new Map(
  FILE_KEYS.flatMap(({ keys }) =>
    keys.flatMap(({ command, keys: pressed }) => pressed.map((key) => [key, command] as const))
  )
)

type Pressed = Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey'>

/** What a key does here, or null to leave it to the app. Shift with a movement key extends the selection. */
export function commandFor(
  event: Pressed,
  view: FileView
): { command: FileCommand; extend: boolean } | null {
  if (event.altKey || (event.ctrlKey && event.metaKey)) {
    return null
  }
  const letter = /^[a-z]$/i.test(event.key)
  const extend = event.shiftKey && (event.key.startsWith('Arrow') || /^[jk]$/i.test(event.key))
  // From Shift and not from the letter itself, so Caps Lock changes nothing.
  const name = !letter
    ? event.key
    : event.shiftKey && !extend
      ? event.key.toUpperCase()
      : event.key.toLowerCase()
  const key = `${event.ctrlKey ? 'Ctrl+' : event.metaKey ? 'Cmd+' : ''}${name}`
  const command = COMMAND_BY_KEY.get(key)
  if (!command) {
    return null
  }
  // In a list the sideways keys walk through folders; in the gallery they walk along a row.
  const sideways =
    view !== 'gallery' && (command === 'left' ? 'parent' : command === 'right' ? 'open' : null)
  return { command: sideways || command, extend }
}
