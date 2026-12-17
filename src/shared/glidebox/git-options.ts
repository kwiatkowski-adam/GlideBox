import type { GlideboxOption } from './glidebox-options'

const GIT = 'Git'
const LOOK = 'Git look'

const color = (key: string, label: string, css: string): GlideboxOption => ({
  key: `git.${key}Color`,
  group: LOOK,
  label,
  kind: 'color',
  fallback: '',
  css
})

export const GIT_OPTIONS: readonly GlideboxOption[] = [
  {
    key: 'git.view',
    group: GIT,
    label: 'A new Git tab starts as',
    help: 'Each one remembers the view you switch it to.',
    kind: 'choice',
    choices: [
      ['inbox', 'Inbox'],
      ['table', 'Table'],
      ['tracks', 'Tracks']
    ],
    fallback: 'inbox'
  },
  {
    key: 'git.folders',
    group: GIT,
    label: 'Also look for repos in',
    help: 'Full paths with a colon between them: a repo, or a folder with repos in it. Your projects are always found.',
    placeholder: '/Users/me/Work:/Users/me/Notes',
    kind: 'text',
    fallback: ''
  },
  {
    key: 'git.hidden',
    group: GIT,
    label: 'Hidden repos',
    help: 'Folders or GitHub names with a colon between them. "Hide this repo" in a repo\'s menu adds one.',
    kind: 'text',
    fallback: ''
  },
  {
    key: 'git.staleDays',
    group: GIT,
    label: 'Remind me of uncommitted changes',
    help: 'Counted from the last commit.',
    kind: 'choice',
    choices: [
      ['0', 'At once'],
      ['1', 'After a day'],
      ['3', 'After 3 days'],
      ['7', 'After a week']
    ],
    fallback: '1'
  },
  {
    key: 'git.refresh',
    group: GIT,
    label: 'Look at all repos every',
    help: 'Only while a Git tab is on screen.',
    kind: 'number',
    min: 5,
    max: 300,
    step: 5,
    unit: 's',
    fallback: 15
  },
  {
    key: 'git.github',
    group: GIT,
    label: 'Ask GitHub',
    help: 'For pull requests, checks, alerts and new commits, once a minute, as the account gh is signed in to.',
    kind: 'switch',
    fallback: true
  },
  {
    key: 'git.away',
    group: GIT,
    label: 'Show "Since you were away" beside the repos',
    kind: 'switch',
    fallback: true
  },
  {
    key: 'git.filesSize',
    group: LOOK,
    label: 'Width of the file list in an open repo',
    kind: 'number',
    min: 20,
    max: 70,
    unit: '%',
    fallback: 38,
    css: '--gb-git-files'
  },
  color('risk', 'Not backed up, failed and removed', '--gb-git-risk-color'),
  color('notice', 'Waiting for you', '--gb-git-notice-color'),
  color('good', 'In order and added', '--gb-git-good-color'),
  color('stop', 'Full stops on the tracks', '--gb-git-stop-color')
]
