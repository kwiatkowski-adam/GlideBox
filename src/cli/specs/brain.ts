import { CLI_GLOBAL_FLAGS as GLOBAL_FLAGS } from '../../shared/cli/cli-argument-boundary'
import type { CommandSpec } from '../discovery/command-spec'

const HERE =
  'Works on the current directory’s project, on this computer, whether or not the app runs.'

export const BRAIN_COMMAND_SPECS: CommandSpec[] = [
  {
    path: ['brain', 'search'],
    summary: 'Search skills, project notes, agent memories and docs',
    usage: 'orca brain search <query> [--limit <n>] [--json]',
    allowedFlags: [...GLOBAL_FLAGS, 'query', 'limit'],
    positionalArgs: ['query'],
    notes: [HERE],
    examples: ['orca brain search "how do we release"']
  },
  {
    path: ['brain', 'read'],
    summary: 'Open a skill, note, memory or part of a doc by name',
    usage: 'orca brain read <name> [--json]',
    allowedFlags: [...GLOBAL_FLAGS, 'name'],
    positionalArgs: ['name'],
    notes: [HERE],
    examples: ['orca brain read skill:release', 'orca brain read doc:docs/setup.md#install']
  },
  {
    path: ['brain', 'save'],
    summary: 'Save a note for the agents that come after',
    usage:
      'orca brain save --title <text> --description <text> --text <markdown> [--kind fact|how-to|decision|pitfall] [--evidence <text>] [--by <name>] [--update <note>] [--for-every-project] [--from-outside] [--anyway] [--json]',
    allowedFlags: [
      ...GLOBAL_FLAGS,
      'title',
      'description',
      'text',
      'kind',
      'evidence',
      'by',
      'update',
      'for-every-project',
      'from-outside',
      'anyway'
    ],
    booleanFlags: ['for-every-project', 'from-outside', 'anyway'],
    notes: [
      HERE,
      'A project note works at once. --for-every-project asks a person to share it; --from-outside holds it back until a person accepts it.'
    ],
    examples: [
      'orca brain save --title "Release needs the key" --description "Unlock the signing key before a release" --kind pitfall --text "Run the unlock step first."'
    ]
  },
  {
    path: ['brain', 'review'],
    summary: 'List the notes that wait for a person, or decide on one',
    usage: 'orca brain review [<note> --accept|--share|--decline] [--json]',
    allowedFlags: [...GLOBAL_FLAGS, 'name', 'accept', 'share', 'decline'],
    booleanFlags: ['accept', 'share', 'decline'],
    positionalArgs: ['name'],
    notes: ['--accept lets agents read it in its project, --share in every project.'],
    examples: [
      'orca brain review',
      'orca brain review shop-1a2b3c4d5e/release-needs-the-key --share'
    ]
  },
  {
    path: ['brain', 'history'],
    summary: 'Show the latest changes to the notes',
    usage: 'orca brain history [<note>] [--limit <n>] [--json]',
    allowedFlags: [...GLOBAL_FLAGS, 'name', 'limit'],
    positionalArgs: ['name']
  },
  {
    path: ['brain', 'undo'],
    summary: 'Undo a change to the notes, the last one by default',
    usage: 'orca brain undo [<change>] [--json]',
    allowedFlags: [...GLOBAL_FLAGS, 'change'],
    positionalArgs: ['change']
  },
  {
    path: ['brain', 'delete'],
    summary: 'Delete a note; undo brings it back',
    usage: 'orca brain delete <note> [--json]',
    allowedFlags: [...GLOBAL_FLAGS, 'name'],
    positionalArgs: ['name']
  },
  {
    path: ['brain', 'check'],
    summary:
      'Find notes with broken links, twins, missing or changed evidence, or no check in 90 days',
    usage: 'orca brain check [--json]',
    allowedFlags: [...GLOBAL_FLAGS],
    notes: ['Only reports; it changes nothing.']
  },
  {
    path: ['brain', 'uses'],
    summary: 'Show what agents got from the Brain',
    usage: 'orca brain uses [--session <id>] [--limit <n>] [--json]',
    allowedFlags: [...GLOBAL_FLAGS, 'session', 'limit']
  },
  {
    path: ['brain', 'serve'],
    summary: 'Serve the Brain to one agent session as MCP tools over stdio',
    usage: 'orca brain serve',
    allowedFlags: [...GLOBAL_FLAGS],
    notes: ['GlideBox adds this to the agents it starts. Any other MCP client can run it too.']
  }
]
