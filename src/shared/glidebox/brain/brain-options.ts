import type { GlideboxOption } from '../glidebox-options'

const BRAIN = 'Brain'

export const BRAIN_OPTIONS: readonly GlideboxOption[] = [
  {
    key: 'brain.on',
    group: BRAIN,
    label: 'Give agents the Brain',
    help: 'Agents can search your skills, notes and project docs, open only what they need, and save what they learn. New sessions get it.',
    kind: 'switch',
    fallback: false
  },
  {
    key: 'brain.hints',
    group: BRAIN,
    label: 'Point agents to what fits',
    help: 'When a prompt clearly matches a skill or a note, the agent is told its name.',
    kind: 'switch',
    fallback: true
  },
  {
    key: 'brain.shortList',
    group: BRAIN,
    label: 'Shorten a skill list that is too long',
    help: 'Claude Code cuts descriptions when you have too many skills. This lists the ones you use and leaves the rest to the Brain. You can still type every skill.',
    kind: 'switch',
    fallback: false
  }
]
