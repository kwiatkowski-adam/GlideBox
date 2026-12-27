import type { GlideboxOption } from './glidebox-options'

const GROUP = 'Shortcut hints'

export const HINT_OPTIONS: readonly GlideboxOption[] = [
  {
    key: 'hints.show',
    group: GROUP,
    label: 'Show shortcuts when you rest on a button or tab',
    help: 'Moving away, clicking or typing hides them.',
    kind: 'switch',
    fallback: true
  },
  {
    key: 'hints.delay',
    group: GROUP,
    label: 'Wait before showing them',
    kind: 'number',
    min: 0.7,
    max: 5,
    step: 0.1,
    unit: 's',
    fallback: 1.2
  }
]
