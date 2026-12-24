import type { GlideboxOption } from '../glidebox-options'

const BRAIN = 'Brain'

export const BRAIN_OPTIONS: readonly GlideboxOption[] = [
  {
    key: 'brain.on',
    group: BRAIN,
    label: 'Give agents the Brain',
    help: 'Agents can search your skills, notes and project docs, open only what they need, and save what they learn. The Brain points them to what fits a prompt or an error that came twice, and doubts notes whose files changed. New sessions get it.',
    kind: 'switch',
    fallback: false
  },
  {
    key: 'brain.shortList',
    group: BRAIN,
    label: 'Shorten the skill list',
    help: 'Claude Code reads its whole skill list with every request. This lists the skills Claude has used and leaves the rest to the Brain, which saves tokens. You can still type every skill.',
    kind: 'switch',
    fallback: true
  },
  {
    key: 'brain.longChats',
    group: BRAIN,
    label: 'Look after long chats',
    help: 'Claude Code sums up a chat at about 150,000 tokens instead of near 400,000, unless you chose a size in Claude Code. The summary stays on this computer, where agents in the same project can search it; one with content from outside waits for you.',
    kind: 'switch',
    fallback: false
  }
]
