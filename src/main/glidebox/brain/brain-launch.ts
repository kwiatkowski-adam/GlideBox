// What a new agent session gets from the Brain. Anything missing or broken leaves the launch as it was.
import { access, readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { basename, join } from 'node:path'
import type { BotToolServer } from '../../../shared/bot-tools'
import { getAppEnvironment, hasAppEnvironment } from '../../../shared/app-lifecycle/app-environment'
import { cmdShimArgument } from '../../bots/bot-tools-claude'
import {
  CLAUDE_CACHED_FLAG_CHECK_BUDGET_MS,
  type ClaudeCliFlag,
  type ClaudeCliFlagSupport,
  type ClaudeCliLaunch
} from '../../claude/cli-capabilities/claude-cli-flag-support'
import { thisAppOrcaCliLauncher } from '../../cli/launchers/this-app-orca-cli-launcher'
import { discoverSkills } from '../../skills/discovery/skill-native-discovery'
import { brainHome } from './brain'
import { choosesCompactSize, claudeSettings } from './brain-claude-settings'
import { BrainNotes } from './brain-notes'
import { brainPlace } from './brain-place'
import { serverChoices } from './brain-servers'
import { brainSetting } from './brain-settings'
import {
  BRAIN_COMPACTED_TOOL,
  BRAIN_HINT_TOOL,
  BRAIN_KEEP_TOOL,
  BRAIN_OUTSIDE_TOOL,
  BRAIN_STUCK_TOOL,
  BRAIN_TOOLS
} from './brain-tools'

export const BRAIN_SERVER = 'glidebox-brain'
const SERVE = ['brain', 'serve']

/** The first Claude Code whose hooks can hand a tool's text to Claude with the prompt. */
export const CLAUDE_BRAIN_SETTINGS: ClaudeCliFlag = {
  option: '--settings',
  firstVersion: '2.1.347'
}

/** The Brain as one more tool server; null when it is off or this host has no `orca` to run it. */
export async function brainServer(taken: ReadonlySet<string>): Promise<BotToolServer | null> {
  try {
    if (!hasAppEnvironment() || taken.has(BRAIN_SERVER) || !brainSetting('brain.on')) {
      return null
    }
    const launcher = thisAppOrcaCliLauncher(getAppEnvironment().getPath('userData'))
    if (!launcher) {
      return null
    }
    await access(launcher)
    // A dev build's Windows launcher is a .cmd, which Node-based agents can only start through cmd.
    return process.platform === 'win32' && /\.(cmd|bat)$/i.test(launcher)
      ? {
          name: BRAIN_SERVER,
          command: 'cmd',
          args: ['/c', launcher, ...SERVE.map(cmdShimArgument)]
        }
      : { name: BRAIN_SERVER, command: launcher, args: SERVE }
  } catch {
    return null
  }
}

/** The same for an agent in WSL, through the guest's own launcher. */
export const wslBrainServer = (launcher: string | null): BotToolServer | null =>
  launcher ? { name: BRAIN_SERVER, command: launcher, args: SERVE } : null

/**
 * Shortens a chat at about 150,000 tokens: measured on 2.1.358, Claude Code starts 33,000 below this
 * number. Much earlier costs more than it saves, as files have to be read again.
 */
const COMPACT_WINDOW = 183_000

const callsTool = (tool: string, input?: Record<string, string>) => ({
  type: 'mcp_tool' as const,
  server: BRAIN_SERVER,
  tool,
  ...(input ? { input } : {}),
  timeout: 5
})

type BrainLaunch = {
  /** The Claude account's folder; null for the default one. */
  configDir: string | null
  /** Servers this launch brings itself: never left out. */
  servers: readonly { name: string }[]
  /** A Bot's chat: what it says stays with the Bot. */
  isBot: boolean
}

/** Whether to shorten long chats earlier: not when the person chose a size, or nobody can tell. */
const shortensHistory = async (cwd: string | undefined, configDir: string | null) =>
  brainSetting('brain.longChats') &&
  !(await claudeSettings(cwd, configDir).then(choosesCompactSize, () => true))

function leftOutServers(cwd: string | undefined, given: BrainLaunch['servers']): string[] {
  if (!cwd) {
    return []
  }
  const home = brainHome()
  // Only looks up the project's name, so it needs no lock.
  const project = new BrainNotes(home, (work) => work()).projectOf(brainPlace(cwd))
  const own = new Set(given.map(({ name }) => name))
  return serverChoices(home, project).leftOut.filter((name) => !own.has(name))
}

/** For one session of Claude Code: may use the Brain without asking, and asks it about each prompt. */
export async function brainClaudeSettings(
  cwd: string | undefined,
  { configDir, servers, isBot }: BrainLaunch
) {
  const shortens = await shortensHistory(cwd, configDir)
  const leftOut = leftOutServers(cwd, servers)
  const session = { session: '${session_id}' }
  return {
    permissions: { allow: BRAIN_TOOLS.map((tool) => `mcp__${BRAIN_SERVER}__${tool.name}`) },
    hooks: {
      UserPromptSubmit: [
        { hooks: [callsTool(BRAIN_HINT_TOOL, { prompt: '${prompt}', ...session })] }
      ],
      ...(shortens
        ? {
            PreCompact: [
              {
                hooks: [callsTool(BRAIN_KEEP_TOOL, { instructions: '${custom_instructions}' })]
              }
            ]
          }
        : {}),
      PostCompact: [
        {
          hooks: [
            callsTool(
              BRAIN_COMPACTED_TOOL,
              isBot
                ? session
                : { ...session, summary: '${compact_summary}', transcript: '${transcript_path}' }
            )
          ]
        }
      ],
      PostToolUseFailure: [
        {
          hooks: [
            callsTool(BRAIN_STUCK_TOOL, {
              tool: '${tool_name}',
              error: '${error}',
              interrupted: '${is_interrupt}'
            })
          ]
        }
      ],
      PostToolUse: [
        {
          matcher: `WebFetch|WebSearch|mcp__(?!${BRAIN_SERVER}__).*`,
          hooks: [callsTool(BRAIN_OUTSIDE_TOOL)]
        }
      ]
    },
    ...(shortens ? { autoCompactWindow: COMPACT_WINDOW } : {}),
    ...(leftOut.length > 0
      ? { deniedMcpServers: leftOut.map((serverName) => ({ serverName })) }
      : {}),
    ...(brainSetting('brain.shortList') ? await shortSkillList(cwd).catch(() => ({})) : {})
  }
}

/** The same for a chat. The user's own `--settings` wins, and so does a Claude too old for them. */
export async function brainClaudeChatOptions(
  tools: { servers: readonly BotToolServer[]; botId: string | null },
  configured: { extraArgs: Record<string, string | null> },
  { cwd, configDir }: { cwd: string; configDir: string | null },
  flags: Pick<ClaudeCliFlagSupport, 'check'> | undefined,
  launch: ClaudeCliLaunch
): Promise<{ settings?: Awaited<ReturnType<typeof brainClaudeSettings>> }> {
  return tools.servers.some((server) => server.name === BRAIN_SERVER) &&
    !Object.hasOwn(configured.extraArgs, 'settings') &&
    (await flags?.check(
      CLAUDE_BRAIN_SETTINGS,
      launch,
      CLAUDE_CACHED_FLAG_CHECK_BUDGET_MS,
      false
    )) === 'supported'
    ? {
        settings: await brainClaudeSettings(cwd, {
          configDir,
          servers: tools.servers,
          isBot: tools.botId !== null
        })
      }
    : {}
}

// About 2,000 tokens in every request; below that, hiding skills gains too little.
const SHORT_ENOUGH = 8_000

/** Skills Claude never used are left to the Brain; they can still be typed. */
async function shortSkillList(
  cwd: string | undefined
): Promise<{ skillOverrides?: Record<string, 'user-invocable-only'> }> {
  const { skills } = await discoverSkills(cwd ? { cwd } : { includeCwd: false })
  const listed = skills.filter((skill) => skill.providers.includes('claude'))
  const length = listed.reduce(
    (sum, skill) => sum + skill.name.length + Math.min(skill.description?.length ?? 0, 1_536),
    0
  )
  if (length <= SHORT_ENOUGH) {
    return {}
  }
  const config = join(process.env.CLAUDE_CONFIG_DIR?.trim() || homedir(), '.claude.json')
  const used: unknown = JSON.parse(await readFile(config, 'utf8')).skillUsage
  // Without a record every skill would look unused.
  if (typeof used !== 'object' || used === null) {
    return {}
  }
  // Claude Code takes no overrides for the skills of plugins.
  const unused = listed
    .filter((skill) => !skill.pluginName)
    .map((skill) => basename(skill.directoryPath))
    .filter((name) => !Object.hasOwn(used, name))
  return { skillOverrides: Object.fromEntries(unused.map((name) => [name, 'user-invocable-only'])) }
}
