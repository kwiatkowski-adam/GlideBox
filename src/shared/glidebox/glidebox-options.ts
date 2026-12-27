// One table drives the settings file, its JSON schema, the CSS and the Settings page: add an option here and all four follow.
import { ATTENTION_OPTIONS } from './attention-options'
import { HINT_OPTIONS } from './hint-options'
import { BRAIN_OPTIONS } from './brain/brain-options'
import { FILE_BROWSER_OPTIONS } from './file-browser-options'
import { GIT_OPTIONS } from './git-options'
import { TAB_BAR_OPTIONS } from './tab-bar-options'

export type GlideboxOption = {
  key: string
  group: string
  label: string
  help?: string
  /** What an empty colour or text field says. */
  placeholder?: string
  /** What the app does when the key is absent; the app then looks and behaves like stock Orca. */
  fallback: string | number | boolean
} & (
  | {
      kind: 'number'
      min: number
      max: number
      step?: number
      unit: 'px' | '%' | 's'
      css?: string
    }
  | { kind: 'choice'; choices: readonly (readonly [value: string, label: string])[] }
  | { kind: 'color'; css?: string }
  | { kind: 'text'; css?: string }
  | { kind: 'switch' }
)

const DIRECTIONS = [
  ['right', 'Right'],
  ['left', 'Left'],
  ['down', 'Below'],
  ['up', 'Above']
] as const

/** Tab types with their own "where it opens" setting. */
export const GLIDEBOX_TAB_TYPES = [
  ['terminal', 'Terminal'],
  ['browser', 'Browser'],
  ['markdown', 'New markdown file'],
  ['file', 'File from the file list'],
  ['files', 'File browser'],
  ['git', 'Git'],
  ['brain', 'Brain'],
  ['simulator', 'Mobile emulator']
] as const
export type GlideboxTabType = (typeof GLIDEBOX_TAB_TYPES)[number][0]

const SPLITS = 'Splits'
const DRAGGING = 'Dragging tabs'
const OPENING = 'Where things open'
const TEXT = 'Text'

export const GLIDEBOX_OPTIONS: readonly GlideboxOption[] = [
  {
    key: 'splits.gap',
    group: SPLITS,
    label: 'Gap between splits',
    kind: 'number',
    min: 0,
    max: 64,
    unit: 'px',
    fallback: 1,
    css: '--gb-gap'
  },
  {
    key: 'splits.padding',
    group: SPLITS,
    label: 'Space around the workspace',
    kind: 'number',
    min: 0,
    max: 64,
    unit: 'px',
    fallback: 0,
    css: '--gb-padding'
  },
  {
    key: 'splits.dividerWidth',
    group: SPLITS,
    label: 'Divider line thickness',
    help: 'Never wider than the gap. 0 hides the line.',
    kind: 'number',
    min: 0,
    max: 16,
    unit: 'px',
    fallback: 1,
    css: '--gb-divider-width'
  },
  {
    key: 'splits.dividerColor',
    group: SPLITS,
    label: 'Divider line colour',
    kind: 'color',
    fallback: '',
    css: '--gb-divider-color'
  },
  {
    key: 'splits.gapColor',
    group: SPLITS,
    label: 'Colour behind the splits',
    kind: 'color',
    fallback: '',
    css: '--gb-canvas-color'
  },
  {
    key: 'splits.radius',
    group: SPLITS,
    label: 'Corner radius',
    kind: 'number',
    min: 0,
    max: 40,
    unit: 'px',
    fallback: 0,
    css: '--gb-radius'
  },
  {
    key: 'splits.borderWidth',
    group: SPLITS,
    label: 'Border thickness',
    kind: 'number',
    min: 0,
    max: 12,
    unit: 'px',
    fallback: 0,
    css: '--gb-border-width'
  },
  {
    key: 'splits.borderColor',
    group: SPLITS,
    label: 'Border colour',
    kind: 'color',
    fallback: '',
    css: '--gb-border-color'
  },
  {
    key: 'splits.focusColor',
    group: SPLITS,
    label: 'Border colour of the focused split',
    kind: 'color',
    fallback: '',
    css: '--gb-focus-color'
  },
  {
    key: 'splits.dimUnfocused',
    group: SPLITS,
    label: 'Dim splits that are not focused',
    kind: 'number',
    min: 0,
    max: 80,
    unit: '%',
    fallback: 0,
    css: '--gb-dim'
  },
  {
    key: 'splits.minSize',
    group: SPLITS,
    label: 'Smallest split size',
    help: 'Share of its parent a split keeps while you drag a divider.',
    kind: 'number',
    min: 2,
    max: 45,
    unit: '%',
    fallback: 15
  },
  {
    key: 'splits.resizeStep',
    group: SPLITS,
    label: 'Keyboard resize step',
    kind: 'number',
    min: 1,
    max: 25,
    unit: '%',
    fallback: 5
  },
  {
    key: 'drag.animation',
    group: DRAGGING,
    label: 'Animation',
    help: 'Live preview moves the splits aside while you are still dragging. It is the heaviest.',
    kind: 'choice',
    choices: [
      ['highlight', 'Highlight only'],
      ['splits', 'Highlight and splits'],
      ['live', 'Live preview']
    ],
    fallback: 'splits'
  },
  {
    key: 'drag.color',
    group: DRAGGING,
    label: 'Highlight colour',
    kind: 'color',
    fallback: '',
    css: '--gb-drop-color'
  },
  {
    key: 'drag.edgeSize',
    group: DRAGGING,
    label: 'Size at the workspace edge',
    help: 'Hold a tab at an outer edge to give it that whole side.',
    kind: 'number',
    min: 10,
    max: 80,
    unit: '%',
    fallback: 33
  },
  ...ATTENTION_OPTIONS,
  ...HINT_OPTIONS,
  ...TAB_BAR_OPTIONS,
  {
    key: 'open.newSplit',
    group: OPENING,
    label: 'A new split starts with',
    help: 'Automatic: a terminal when you split a terminal, otherwise the chooser.',
    kind: 'choice',
    choices: [
      ['auto', 'Automatic'],
      ['chooser', 'Chooser'],
      ['terminal', 'Terminal'],
      ['browser', 'Browser'],
      ['markdown', 'Markdown file'],
      ['files', 'File browser'],
      ['git', 'Git'],
      ['brain', 'Brain']
    ],
    fallback: 'auto'
  },
  {
    key: 'open.side',
    group: OPENING,
    label: 'Links and previews open to the',
    help: 'Used when the workspace has no second split yet.',
    kind: 'choice',
    choices: DIRECTIONS,
    fallback: 'right'
  },
  ...GLIDEBOX_TAB_TYPES.map(([type, label]): GlideboxOption => ({
    key: `open.${type}`,
    group: OPENING,
    label,
    kind: 'choice',
    choices: [['same', 'Same split'], ['last', 'Last split used for it'], ...DIRECTIONS],
    fallback: type === 'simulator' ? 'right' : 'same'
  })),
  ...FILE_BROWSER_OPTIONS,
  ...GIT_OPTIONS,
  ...BRAIN_OPTIONS,
  {
    key: 'splits.terminalPanes',
    group: OPENING,
    label: 'Split terminals inside one tab',
    help: "Orca's older behaviour. Those panes can only hold terminals.",
    kind: 'switch',
    fallback: false
  },
  {
    key: 'text.uiFont',
    group: TEXT,
    label: 'App font',
    help: 'Terminal, editor and chat fonts are in Appearance.',
    kind: 'text',
    fallback: '',
    css: '--app-font-family'
  },
  {
    key: 'text.codeFont',
    group: TEXT,
    label: 'Code font in the app',
    kind: 'text',
    fallback: '',
    css: '--font-mono'
  },
  {
    key: 'text.scale',
    group: TEXT,
    label: 'App size',
    help: 'Scales text and spacing of the app around your tabs.',
    kind: 'number',
    min: 70,
    max: 160,
    step: 5,
    unit: '%',
    fallback: 100
  }
]

export const GLIDEBOX_OPTION_BY_KEY: ReadonlyMap<string, GlideboxOption> = new Map(
  GLIDEBOX_OPTIONS.map((option) => [option.key, option])
)
