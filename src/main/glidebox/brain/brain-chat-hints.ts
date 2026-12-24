// Hints for chats whose agent has no hook to ask for one: they ride ahead of the person's words.
import type { AgentJournalMessageItem } from '../../../shared/agent-session/journal/agent-session-journal-types'
import type { AgentSessionRecord } from '../../../shared/agent-session/lifecycle/agent-session-record'
import { BoundedMap } from '../../../shared/collections/bounded-map'
import { splitWorktreeId } from '../../../shared/worktree/id'
import { roughTokens } from './brain-words'
import { appBrain } from './brain'
import { hintAnswer } from './brain-answers'
import { brainSetting } from './brain-settings'
import { recordBrainUse } from './brain-uses'

const said = new BoundedMap<string, Set<string>>({ maxEntries: 500 })

/** Null most of the time. Never throws and never waits: a chat must not notice a broken Brain. */
export function brainChatHint(
  record: Pick<AgentSessionRecord, 'sessionId' | 'provider' | 'location' | 'launchDirectory'>,
  body: Pick<AgentJournalMessageItem, 'role' | 'blocks' | 'command' | 'from' | 'origin'>
): string | null {
  try {
    const cwd = record.launchDirectory ?? splitWorktreeId(record.location.workspaceId)?.worktreePath
    if (
      !cwd ||
      // Claude Code asks for its hints itself.
      record.provider === 'claude' ||
      body.role !== 'user' ||
      body.command ||
      body.from ||
      body.origin ||
      !brainSetting('brain.on') ||
      !brainSetting('brain.hints')
    ) {
      return null
    }
    const prompt = body.blocks
      .flatMap((block) => (block.type === 'text' ? [block.text] : []))
      .join('\n')
    const brain = appBrain()
    const seen = said.get(record.sessionId) ?? new Set<string>()
    const hits = brain.hints(cwd, prompt, (item) => seen.has(item.ref))
    void brain.refresh(cwd).catch(() => {})
    if (hits.length === 0) {
      return null
    }
    const answer = hintAnswer(hits)
    hits.forEach((hit) => seen.add(hit.ref))
    said.set(record.sessionId, seen)
    recordBrainUse(brain.home, {
      session: record.sessionId,
      agent: record.provider,
      project: brain.place(cwd).project,
      action: 'hint',
      refs: hits.map((hit) => hit.ref),
      tokens: roughTokens(answer)
    })
    return answer
  } catch (error) {
    console.warn('[glidebox] no Brain hint for this message', error)
    return null
  }
}
