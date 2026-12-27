import { useEffect, useRef } from 'react'
import { useAppStoreEntry } from '@/store/use-app-store-keys'
import { AGENT_NEEDS, type AgentNeed } from '../../../shared/glidebox/attention-options'
import {
  agentTabsIn,
  markFocusedTabSeen,
  needIn,
  useAgentNeeds,
  useHiddenNeed
} from './agent-attention'
import { useGlideboxSetting } from './glidebox-store'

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

/** The ring around a split whose visible agent finished or needs the person. An agent in a tab behind
 *  lights only that tab (useHiddenNeed), unless the tab bar is hidden and there is no tab to light. */
export function AttentionRing({
  groupId,
  worktreeId
}: {
  groupId: string
  worktreeId: string
}): React.JSX.Element {
  const tabs = useAppStoreEntry('unifiedTabsByWorktree', worktreeId)
  const groups = useAppStoreEntry('groupsByWorktree', worktreeId)
  const group = groups?.find((candidate) => candidate.id === groupId)
  const hasTabBar = useGlideboxSetting<string>('tabBar.side') !== 'hidden'
  const { shown, hidden } = agentTabsIn(group, tabs)
  const need = useAgentNeeds((needs) => needIn(needs, hasTabBar ? shown : [...shown, ...hidden]))
  const hiddenNeed = useHiddenNeed(hidden)
  // Moving here clears the ring; merely opening the workspace does not, or nobody would see it.
  const focused = useAppStoreEntry('activeGroupIdByWorktree', worktreeId)
  const place = `${focused} ${group?.activeTabId}`
  const lastPlace = useRef(place)
  useEffect(() => {
    if (lastPlace.current !== place) {
      lastPlace.current = place
      if (focused === groupId) {
        markFocusedTabSeen()
      }
    }
  }, [place, focused, groupId])
  return (
    <>
      <RingLayers need={need} />
      {hiddenNeed ? <span hidden data-hidden-tab-need={hiddenNeed} /> : null}
    </>
  )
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
