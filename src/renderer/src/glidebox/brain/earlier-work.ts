import { withTimeout } from '../../../../shared/concurrency/promise-timeout-fallback'
import type { AgentSessionContinuationSource } from '../../../../shared/agent-session/conversation-context/agent-session-continuation'

/** What a session on this computer said of its work, for the agent that takes over; null when nothing is kept. */
export async function earlierWorkOf(
  session: string | null | undefined
): Promise<AgentSessionContinuationSource['earlierWork']> {
  const brain = window.api.glidebox?.brain
  if (!session || !brain) {
    return null
  }
  const record = await withTimeout(
    brain.sessionRecord(session).catch(() => null),
    2_000,
    null
  )
  return record && { text: record.body, at: `${record.created.slice(0, 16).replace('T', ' ')} UTC` }
}
