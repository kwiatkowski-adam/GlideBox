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
    label: 'Shorten the skill list',
    help: 'Claude Code reads its whole skill list with every request. This lists the skills Claude has used and leaves the rest to the Brain, which saves tokens. You can still type every skill.',
    kind: 'switch',
    fallback: true
  }
]
