// `brain serve`: the Brain's tools over stdio, one process for each agent session. Answered by hand as in
// mcp-no-tools-server.ts: the SDK's own server would load a schema validator for every session.
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import type { Transport } from '@modelcontextprotocol/sdk/shared/transport.js'
import {
  ErrorCode,
  LATEST_PROTOCOL_VERSION,
  SUPPORTED_PROTOCOL_VERSIONS,
  type JSONRPCMessage
} from '@modelcontextprotocol/sdk/types.js'
import { waitForShutdown } from '../../mcp-servers/agent-files/mcp-http-bridge-protocol'
import { Brain } from './brain'
import { brainSetting } from './brain-settings'
import { BRAIN_TOOLS, BrainSession } from './brain-tools'

type Request = Extract<JSONRPCMessage, { method: string }>
type Result = Record<string, unknown>

const INSTRUCTIONS =
  'GlideBox Brain knows the skills, notes and docs available here. Search it before exploring, open only what you need. Before you finish, if something here was not what it looked like or took several steps to find out, save it with brain_save so the next agent knows; most tasks have nothing to save.'

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const AGENTS: Record<string, string> = { 'claude-code': 'claude', 'codex-mcp-client': 'codex' }

async function answer(
  request: Request,
  version: string,
  session: BrainSession
): Promise<Result | null> {
  const params: Record<string, unknown> = request.params ?? {}
  switch (request.method) {
    case 'initialize': {
      const name = isRecord(params.clientInfo) ? params.clientInfo.name : null
      if (typeof name === 'string' && name.trim()) {
        session.agent = AGENTS[name] ?? name.trim().slice(0, 60)
      }
      const asked = params.protocolVersion
      return {
        protocolVersion:
          typeof asked === 'string' && SUPPORTED_PROTOCOL_VERSIONS.includes(asked)
            ? asked
            : LATEST_PROTOCOL_VERSION,
        capabilities: { tools: {} },
        serverInfo: { name: 'glidebox-brain', title: 'GlideBox Brain', version },
        instructions: INSTRUCTIONS
      }
    }
    case 'ping':
      return {}
    case 'tools/list':
      return { tools: BRAIN_TOOLS.map((tool) => ({ ...tool, _meta: LOADED })) }
    case 'tools/call': {
      const args = isRecord(params.arguments) ? params.arguments : {}
      try {
        return { content: [{ type: 'text', text: await session.call(String(params.name), args) }] }
      } catch (error) {
        const reason = error instanceof Error ? error.message : String(error)
        return { content: [{ type: 'text', text: reason }], isError: true }
      }
    }
    default:
      return null
  }
}

export function answerWithBrain(
  transport: Transport,
  version: string,
  session: BrainSession
): void {
  transport.onmessage = (message: JSONRPCMessage) => {
    if (!('method' in message) || !('id' in message)) {
      return
    }
    const { id } = message
    void answer(message, version, session)
      .then((result) =>
        transport.send(
          result
            ? { jsonrpc: '2.0', id, result }
            : {
                jsonrpc: '2.0',
                id,
                error: { code: ErrorCode.MethodNotFound, message: 'Method not found' }
              }
        )
      )
      .catch(() => {})
  }
}

// Claude Code lists other servers' tools by name only; three small ones are cheaper than a look-up each time.
const LOADED = { 'anthropic/alwaysLoad': true }

export async function serveBrain(
  cwd: string,
  version: string,
  sessionId: string | null
): Promise<void> {
  // Only the protocol may reach stdout; what this process logs would break the session.
  console.log = console.info = console.debug = console.error
  const brain = new Brain()
  void brain.refresh(cwd).catch((error: unknown) => console.error('[glidebox] Brain index', error))
  const stdio = new StdioServerTransport(process.stdin, process.stdout)
  answerWithBrain(
    stdio,
    version,
    new BrainSession(brain, cwd, sessionId, () => brainSetting('brain.hints'))
  )
  const ended = waitForShutdown()
  await stdio.start()
  await ended
  await stdio.close()
  brain.close()
}
