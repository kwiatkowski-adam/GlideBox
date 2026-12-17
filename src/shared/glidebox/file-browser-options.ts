import { FILE_ICON_FAMILIES } from './file-icons'
import type { GlideboxOption } from './glidebox-options'

const FILES = 'File browser'
const LOOK = 'File browser look'
const ICONS = 'File browser icons'

const px = (
  key: string,
  label: string,
  [min, fallback, max]: [number, number, number],
  css: string,
  help?: string
): GlideboxOption => ({
  key: `files.${key}`,
  group: LOOK,
  label,
  help,
  kind: 'number',
  min,
  max,
  unit: 'px',
  fallback,
  css
})

const color = (key: string, label: string, css: string, help?: string): GlideboxOption => ({
  key: `files.${key}Color`,
  group: LOOK,
  label,
  help,
  kind: 'color',
  fallback: '',
  css
})

const iconColor = (key: string, label: string, css: string, help?: string): GlideboxOption => ({
  key,
  group: ICONS,
  label,
  help,
  kind: 'color',
  placeholder: 'Colour per type',
  fallback: '',
  css
})

const toggle = (key: string, label: string, fallback: boolean, help?: string): GlideboxOption => ({
  key: `files.${key}`,
  group: FILES,
  label,
  help,
  kind: 'switch',
  fallback
})

export const FILE_BROWSER_OPTIONS: readonly GlideboxOption[] = [
  {
    key: 'files.view',
    group: FILES,
    label: 'A new file browser starts as',
    help: 'Each one remembers the view you switch it to.',
    kind: 'choice',
    choices: [
      ['list', 'List'],
      ['columns', 'Columns'],
      ['gallery', 'Gallery']
    ],
    fallback: 'list'
  },
  {
    key: 'files.openIn',
    group: FILES,
    label: 'An opened file goes to',
    kind: 'choice',
    choices: [
      ['own', 'Its own split'],
      ['shared', 'One split for all files'],
      ['same', "The file browser's split"]
    ],
    fallback: 'own'
  },
  {
    key: 'files.terminalSide',
    group: FILES,
    label: '"Open terminal here" splits to the',
    kind: 'choice',
    choices: [
      ['down', 'Below'],
      ['right', 'Right'],
      ['left', 'Left'],
      ['up', 'Above']
    ],
    fallback: 'down'
  },
  {
    key: 'files.openWith',
    group: FILES,
    label: 'Open with the mouse by',
    kind: 'choice',
    choices: [
      ['double', 'Double click'],
      ['single', 'Single click']
    ],
    fallback: 'double'
  },
  {
    key: 'files.preview',
    group: FILES,
    label: 'Preview of the highlighted file',
    help: 'Automatic: beside the list when there is room, otherwise below it.',
    kind: 'choice',
    choices: [
      ['auto', 'Automatic'],
      ['right', 'Right'],
      ['below', 'Below'],
      ['off', 'Off']
    ],
    fallback: 'auto'
  },
  {
    key: 'files.previewSize',
    group: FILES,
    label: 'Preview size',
    help: 'Or drag the line beside it.',
    kind: 'number',
    min: 20,
    max: 80,
    unit: '%',
    fallback: 40,
    css: '--gb-files-preview'
  },
  {
    key: 'files.sort',
    group: FILES,
    label: 'Sort by',
    kind: 'choice',
    choices: [
      ['name', 'Name'],
      ['changed', 'Date changed'],
      ['size', 'Size'],
      ['kind', 'Kind']
    ],
    fallback: 'name'
  },
  toggle('foldersFirst', 'Folders first', true),
  toggle('hidden', 'Show hidden files', false, 'Names that start with a dot.'),
  toggle(
    'searchBelow',
    'Search the folders below too',
    true,
    'Uses the index macOS keeps for Spotlight. Off searches only the folder on screen.'
  ),
  toggle('places', 'Show places', true, 'The column with Home, pinned folders and disks.'),
  {
    key: 'files.pinned',
    group: FILES,
    label: 'Pinned folders',
    help: 'Full paths with a colon between them. Easier: right-click a folder and pin it.',
    kind: 'text',
    fallback: ''
  },
  toggle('changed', 'Show the date column', true),
  toggle('size', 'Show the size column', true),
  toggle('kind', 'Show the kind column', false),
  toggle('git', 'Show git changes', true),
  {
    key: 'files.parents',
    group: FILES,
    label: 'Folders above, in Columns',
    help: 'As many as fit.',
    kind: 'choice',
    choices: [
      ['0', 'None'],
      ['1', 'One'],
      ['2', 'Two'],
      ['3', 'Three']
    ],
    fallback: '2'
  },
  {
    key: 'files.keyBar',
    group: FILES,
    label: 'Key hints at the bottom',
    kind: 'choice',
    choices: [
      ['columns', 'In Columns only'],
      ['always', 'In every view'],
      ['never', 'Never']
    ],
    fallback: 'columns'
  },
  toggle('confirmTrash', 'Ask before moving to the Trash', false),
  {
    key: 'files.font',
    group: LOOK,
    label: 'Font',
    kind: 'text',
    fallback: '',
    css: '--gb-files-font'
  },
  px('textSize', 'Text size', [9, 13, 24], '--gb-files-text'),
  px('rowHeight', 'Row height', [18, 34, 72], '--gb-files-row'),
  px('iconSize', 'Icon size', [8, 15, 48], '--gb-files-icon'),
  px('radius', 'Corner radius of rows and tiles', [0, 7, 30], '--gb-files-radius'),
  px('barHeight', 'Top bar height', [28, 44, 80], '--gb-files-bar'),
  px('placesWidth', 'Places width', [100, 158, 400], '--gb-files-places', 'Or drag its edge.'),
  px('columnWidth', 'Column width', [110, 200, 600], '--gb-files-column', 'Or drag its edge.'),
  px('tileSize', 'Smallest tile in Gallery', [90, 220, 640], '--gb-files-tile'),
  px('tileGap', 'Space between tiles', [0, 6, 60], '--gb-files-tile-gap'),
  {
    key: 'files.tileShape',
    group: LOOK,
    label: 'Tile shape',
    kind: 'choice',
    choices: [
      ['16/9', 'Wide (16:9)'],
      ['4/3', 'Classic (4:3)'],
      ['1/1', 'Square'],
      ['3/4', 'Tall (3:4)']
    ],
    fallback: '16/9'
  },
  {
    key: 'files.tileFit',
    group: LOOK,
    label: 'Pictures in tiles',
    kind: 'choice',
    choices: [
      ['cover', 'Fill the tile'],
      ['contain', 'Show all of it']
    ],
    fallback: 'cover'
  },
  color('background', 'Background', '--gb-files-background'),
  color('bar', 'Top bar', '--gb-files-bar-color'),
  color('places', 'Places background', '--gb-files-places-color'),
  color('preview', 'Preview background', '--gb-files-preview-color'),
  color('tile', 'Tile background', '--gb-files-tile-color'),
  color('text', 'Text', '--gb-files-text-color'),
  color('muted', 'Quiet text', '--gb-files-muted-color', 'Dates, sizes and hints.'),
  color('line', 'Lines', '--gb-files-line-color'),
  color('hover', 'Under the mouse', '--gb-files-hover-color'),
  color('selection', 'Highlighted file', '--gb-files-selection-color'),
  color('outline', 'Line around the highlighted file', '--gb-files-outline-color'),
  color('marked', 'Selected files', '--gb-files-marked-color'),
  {
    key: 'files.icons',
    group: ICONS,
    label: 'Icons',
    help: "An icon theme from a plugin replaces GlideBox's own.",
    kind: 'choice',
    choices: [
      ['color', 'A colour per file type'],
      ['plain', 'One quiet colour'],
      ['app', 'Same as the rest of the app']
    ],
    fallback: 'color'
  },
  iconColor('files.folderColor', 'Folders', '--gb-files-folder-color'),
  iconColor('files.iconColor', 'All files', '--gb-files-icon-color', 'One colour for every type.'),
  ...FILE_ICON_FAMILIES.map(([family, label]) =>
    iconColor(`files.icon.${family}`, label, `--gb-icon-${family}`)
  ),
  {
    key: 'files.iconTypes',
    group: ICONS,
    label: 'Single file types',
    help: 'An ending or file name with a colour, a Nerd Font character, or both. Commas between them.',
    kind: 'text',
    placeholder: 'psd=#31a8ff, blend=orange',
    fallback: ''
  }
]
