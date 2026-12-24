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
import { brainSetting } from './brain-settings'
import { BRAIN_HINT_TOOL, BRAIN_OUTSIDE_TOOL, BRAIN_TOOLS } from './brain-tools'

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

const callsTool = (tool: string, input?: Record<string, string>) => ({
  type: 'mcp_tool' as const,
  server: BRAIN_SERVER,
  tool,
  ...(input ? { input } : {}),
  timeout: 5
})

/** For one session of Claude Code: may use the Brain without asking, and asks it about each prompt. */
export async function brainClaudeSettings(cwd: string | undefined) {
  return {
    permissions: { allow: BRAIN_TOOLS.map((tool) => `mcp__${BRAIN_SERVER}__${tool.name}`) },
    hooks: {
      UserPromptSubmit: [
        // eslint-disable-next-line no-template-curly-in-string -- Claude Code fills these in.
        { hooks: [callsTool(BRAIN_HINT_TOOL, { prompt: '${prompt}', session: '${session_id}' })] }
      ],
      PostToolUse: [
        {
          matcher: `WebFetch|WebSearch|mcp__(?!${BRAIN_SERVER}__).*`,
          hooks: [callsTool(BRAIN_OUTSIDE_TOOL)]
        }
      ]
    },
    ...(brainSetting('brain.shortList') ? await shortSkillList(cwd).catch(() => ({})) : {})
  }
}

/** The same for a chat. The user's own `--settings` wins, and so does a Claude too old for them. */
export async function brainClaudeChatOptions(
  tools: { servers: readonly BotToolServer[] },
  configured: { extraArgs: Record<string, string | null> },
  cwd: string,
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
    ? { settings: await brainClaudeSettings(cwd) }
    : {}
}

// Measured on 2.1.358: past about this much text Claude Code drops descriptions.
const LIST_FITS = 30_000

/** When the list no longer fits: skills Claude never used are left to the Brain; they can still be typed. */
async function shortSkillList(
  cwd: string | undefined
): Promise<{ skillOverrides?: Record<string, 'user-invocable-only'> }> {
  const { skills } = await discoverSkills(cwd ? { cwd } : { includeCwd: false })
  const listed = skills.filter((skill) => skill.providers.includes('claude'))
  const length = listed.reduce(
    (sum, skill) => sum + skill.name.length + Math.min(skill.description?.length ?? 0, 1_536),
    0
  )
  if (length <= LIST_FITS) {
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
