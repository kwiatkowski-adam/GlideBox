import type { GlideboxOption } from './glidebox-options'

const FILES = 'File browser'

export const FILE_BROWSER_OPTIONS: readonly GlideboxOption[] = [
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
    kind: 'number',
    min: 20,
    max: 80,
    unit: '%',
    fallback: 50
  }
]
