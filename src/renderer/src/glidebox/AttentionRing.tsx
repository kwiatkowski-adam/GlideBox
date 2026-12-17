import { useCallback, useEffect, useRef } from 'react'
import { useAppStoreEntry } from '@/store/use-app-store-keys'
import { AGENT_NEEDS, type AgentNeed } from '../../../shared/glidebox/attention-options'
import { markFocusedSplitSeen, needInSplit, useAgentNeeds } from './agent-attention'

/** One layer per need, always there, so a ring can fade out in its own colour. Styled in glidebox.css. */
function RingLayers({ need }: { need: AgentNeed | null }): React.JSX.Element[] {
  return AGENT_NEEDS.map(([kind]) => (
    <div
      key={kind}
      aria-hidden="true"
      data-agent-need={kind}
      data-lit={need === kind ? '' : undefined}
    >
      <span />
    </div>
  ))
}

/** The ring around a split whose agent finished or needs the person. */
export function AttentionRing({
  groupId,
  worktreeId
}: {
  groupId: string
  worktreeId: string
}): React.JSX.Element {
  const tabs = useAppStoreEntry('unifiedTabsByWorktree', worktreeId)
  const need = useAgentNeeds(
    useCallback((needs) => needInSplit(needs, groupId, tabs), [groupId, tabs])
  )
  // Moving here clears the ring; merely opening the workspace does not, or nobody would see it.
  const focused = useAppStoreEntry('activeGroupIdByWorktree', worktreeId)
  const lastFocused = useRef(focused)
  useEffect(() => {
    if (lastFocused.current !== focused) {
      lastFocused.current = focused
      if (focused === groupId) {
        markFocusedSplitSeen()
      }
    }
  }, [focused, groupId])
  return <RingLayers need={need} />
}

/** Both rings as they look now, for the settings page. */
export function AttentionPreview(): React.JSX.Element {
  return (
    <div data-settings-row="" className="grid grid-cols-2 gap-3 py-3">
      {AGENT_NEEDS.map(([need, label]) => (
        <div
          key={need}
          className="relative flex h-28 items-center justify-center overflow-hidden rounded-md border border-border bg-background text-xs text-muted-foreground"
        >
          {label}
          <RingLayers need={need} />
        </div>
      ))}
    </div>
  )
}
