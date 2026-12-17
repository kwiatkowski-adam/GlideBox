import type { GlideboxOption } from './glidebox-options'

export const ATTENTION_GROUP = 'When an agent needs you'

/** Why a split asks for attention, with the name the settings preview shows. */
export const AGENT_NEEDS = [
  ['done', 'Finished'],
  ['input', 'Needs your input']
] as const
export type AgentNeed = (typeof AGENT_NEEDS)[number][0]

export const ATTENTION_OPTIONS: readonly GlideboxOption[] = [
  {
    key: 'attention.show',
    group: ATTENTION_GROUP,
    label: 'Ring around its split',
    help: 'Goes away when you click, type in or move to that split.',
    kind: 'choice',
    choices: [
      ['both', 'Finished or needs input'],
      ['input', 'Only needs input'],
      ['done', 'Only finished'],
      ['off', 'Off']
    ],
    fallback: 'both'
  },
  {
    key: 'attention.focused',
    group: ATTENTION_GROUP,
    label: 'Also around the split you are in',
    help: 'Without this, the split you are in only gets a ring while GlideBox is in the background.',
    kind: 'switch',
    fallback: false
  },
  {
    key: 'attention.style',
    group: ATTENTION_GROUP,
    label: 'Ring colours',
    help: 'Ink is still when the agent finished and turns when it needs you. A colour set below replaces it.',
    kind: 'choice',
    choices: [
      ['ink', 'GlideBox ink'],
      ['theme', 'From the theme']
    ],
    fallback: 'ink'
  },
  {
    key: 'attention.doneColor',
    group: ATTENTION_GROUP,
    label: 'Colour when finished',
    kind: 'color',
    fallback: '',
    css: '--gb-attention-done'
  },
  {
    key: 'attention.inputColor',
    group: ATTENTION_GROUP,
    label: 'Colour when it needs your input',
    kind: 'color',
    fallback: '',
    css: '--gb-attention-input'
  },
  {
    key: 'attention.width',
    group: ATTENTION_GROUP,
    label: 'Border thickness',
    help: '0 hides the border.',
    kind: 'number',
    min: 0,
    max: 24,
    unit: 'px',
    fallback: 3,
    css: '--gb-attention-width'
  },
  {
    key: 'attention.opacity',
    group: ATTENTION_GROUP,
    label: 'Border opacity',
    kind: 'number',
    min: 5,
    max: 100,
    unit: '%',
    fallback: 100,
    css: '--gb-attention-opacity'
  },
  {
    key: 'attention.glow',
    group: ATTENTION_GROUP,
    label: 'Glow size',
    help: 'How far the light reaches into the split.',
    kind: 'number',
    min: 0,
    max: 200,
    unit: 'px',
    fallback: 12,
    css: '--gb-attention-glow'
  },
  {
    key: 'attention.fill',
    group: ATTENTION_GROUP,
    label: 'Fill strength',
    help: 'Tints the whole split. Text stays readable up to about 30.',
    kind: 'number',
    min: 0,
    max: 90,
    unit: '%',
    fallback: 0,
    css: '--gb-attention-fill'
  },
  {
    key: 'attention.fillColor',
    group: ATTENTION_GROUP,
    label: 'Fill colour',
    help: 'Empty means the same as the border.',
    kind: 'color',
    fallback: '',
    css: '--gb-attention-fill-color'
  },
  {
    key: 'attention.pulse',
    group: ATTENTION_GROUP,
    label: 'Pulse',
    help: 'Pulsing the fill uses a strength of 18 unless you set one.',
    kind: 'choice',
    choices: [
      ['none', 'Nothing'],
      ['border', 'Border'],
      ['fill', 'Fill'],
      ['both', 'Border and fill']
    ],
    fallback: 'none'
  },
  {
    key: 'attention.pulseSpeed',
    group: ATTENTION_GROUP,
    label: 'Length of one pulse',
    kind: 'number',
    min: 0.4,
    max: 10,
    step: 0.1,
    unit: 's',
    fallback: 2,
    css: '--gb-attention-speed'
  },
  {
    key: 'attention.pulseFor',
    group: ATTENTION_GROUP,
    label: 'Keep pulsing',
    kind: 'choice',
    choices: [
      ['always', 'Until you go there'],
      ['short', 'Three times, then stay lit']
    ],
    fallback: 'always'
  }
]
