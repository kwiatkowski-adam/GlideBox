import type { GlideboxOption } from './glidebox-options'

const GROUP = 'Tab bar'

export const TAB_BAR_OPTIONS: readonly GlideboxOption[] = [
  {
    key: 'tabBar.side',
    group: GROUP,
    label: 'Side',
    kind: 'choice',
    choices: [
      ['top', 'Top'],
      ['bottom', 'Bottom'],
      ['left', 'Left'],
      ['right', 'Right'],
      ['hidden', 'Hidden']
    ],
    fallback: 'top'
  },
  {
    key: 'tabBar.height',
    group: GROUP,
    label: 'Height',
    help: 'For a bar on the top or bottom.',
    kind: 'number',
    min: 20,
    max: 80,
    unit: 'px',
    fallback: 36,
    css: '--gb-bar-height'
  },
  {
    key: 'tabBar.width',
    group: GROUP,
    label: 'Width',
    help: 'For a bar on the left or right.',
    kind: 'number',
    min: 48,
    max: 480,
    unit: 'px',
    fallback: 180,
    css: '--gb-bar-width'
  },
  {
    key: 'tabBar.shape',
    group: GROUP,
    label: 'Tab shape',
    kind: 'choice',
    choices: [
      ['rounded', 'Rounded'],
      ['square', 'Square'],
      ['pill', 'Pill'],
      ['underline', 'Underline'],
      ['block', 'Full block']
    ],
    fallback: 'rounded'
  },
  {
    key: 'tabBar.tabHeight',
    group: GROUP,
    label: 'Tab height',
    kind: 'number',
    min: 16,
    max: 64,
    unit: 'px',
    fallback: 26,
    css: '--pill-height'
  },
  {
    key: 'tabBar.tabMinWidth',
    group: GROUP,
    label: 'Narrowest tab',
    kind: 'number',
    min: 28,
    max: 400,
    unit: 'px',
    fallback: 88,
    css: '--gb-tab-min'
  },
  {
    key: 'tabBar.tabMaxWidth',
    group: GROUP,
    label: 'Widest tab',
    kind: 'number',
    min: 60,
    max: 800,
    unit: 'px',
    fallback: 220,
    css: '--gb-tab-max'
  },
  {
    key: 'tabBar.gap',
    group: GROUP,
    label: 'Gap between tabs',
    kind: 'number',
    min: 0,
    max: 32,
    unit: 'px',
    fallback: 6,
    css: '--tab-strip-gap'
  },
  {
    key: 'tabBar.inset',
    group: GROUP,
    label: 'Space before the first tab',
    kind: 'number',
    min: 0,
    max: 48,
    unit: 'px',
    fallback: 6,
    css: '--tab-strip-inset'
  },
  {
    key: 'tabBar.fontSize',
    group: GROUP,
    label: 'Tab text size',
    kind: 'number',
    min: 8,
    max: 24,
    unit: 'px',
    fallback: 12,
    css: '--gb-tab-font-size'
  }
]
