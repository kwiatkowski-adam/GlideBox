import { create } from 'zustand'
import { useAppStore } from '@/store/index'
import { subscribeAppStoreKeys } from '@/store/use-app-store-keys'
import { paneKeyTabId } from '@/store/slices/workspace-attention/workspace-live-markers'
import { isAgentSubjectUnread } from '@/attention/agent-attention-acknowledgement'
import { isOrcaWindowForegroundFocused } from '@/attention/orca-window-foreground-focus'
import { addAppKeyListener, removeAppKeyListener } from '@/lib/keyboard/app-keyboard-router'
import { chatPaneAddressTabId } from '../../../shared/agent-session/view/chat-pane-address'
import { isStructuredTab } from '../../../shared/agent-session/view/structured-agent-session-tab'
import type { AgentStatusEntry } from '../../../shared/agent-status/contracts/agent-status-types'
import type { AgentNeed } from '../../../shared/glidebox/attention-options'
import type { Tab } from '../../../shared/workspace-layout/tab-groups/tab-types'
import { glideboxSetting } from './glidebox-store'

/** Agents that want the person, by pane key. Orca's own unread marks do not fit here: they clear
 *  as soon as a split is on screen, and a ring is for a split that is visible but not looked at. */
export const useAgentNeeds = create<Record<string, AgentNeed>>(() => ({}))

/** What an agent wants, and an id that stays the same for as long as it is the same request. */
export function readAgentNeed(entry: AgentStatusEntry): { need: AgentNeed | null; turn: string } {
  const { state, stateStartedAt, turnEndedAt = stateStartedAt } = entry
  if (state === 'blocked' || state === 'waiting') {
    return { need: 'input', turn: `input:${stateStartedAt}` }
  }
  // Monitoring: the turn is over and only background commands still run.
  if (state === 'done' || entry.workingMode === 'monitoring') {
    const isNews = !entry.sessionBoundary && !entry.interrupted
    return { need: isNews ? 'done' : null, turn: `done:${turnEndedAt}` }
  }
  return { need: null, turn: 'working' }
}

/** The pane-key prefixes of the agents in one split. */
function agentTabsIn(groupId: string, tabs: readonly Tab[] | undefined): Set<string> {
  return new Set(
    (tabs ?? [])
      .filter((tab) => tab.groupId === groupId)
      .map((tab) => (isStructuredTab(tab) ? chatPaneAddressTabId(tab.entityId) : tab.entityId))
  )
}

export function needInSplit(
  needs: Record<string, AgentNeed>,
  groupId: string,
  tabs: readonly Tab[] | undefined
): AgentNeed | null {
  const keys = Object.keys(needs)
  if (keys.length === 0) {
    return null
  }
  const agents = agentTabsIn(groupId, tabs)
  const here = keys.filter((key) => agents.has(paneKeyTabId(key) ?? '')).map((key) => needs[key])
  return here.includes('input') ? 'input' : (here[0] ?? null)
}

function agentsInFocusedSplit(): Set<string> {
  const state = useAppStore.getState()
  const worktreeId = state.activeWorktreeId
  if (state.activeView !== 'terminal' || !worktreeId) {
    return new Set()
  }
  const groupId =
    state.activeGroupIdByWorktree[worktreeId] ?? state.groupsByWorktree[worktreeId]?.[0]?.id
  return groupId ? agentTabsIn(groupId, state.unifiedTabsByWorktree[worktreeId]) : new Set()
}

export function markFocusedSplitSeen(): void {
  const needs = Object.entries(useAgentNeeds.getState())
  if (needs.length === 0) {
    return
  }
  const seen = agentsInFocusedSplit()
  const left = needs.filter(([key]) => !seen.has(paneKeyTabId(key) ?? ''))
  if (left.length < needs.length) {
    useAgentNeeds.setState(Object.fromEntries(left), true)
  }
}

/** Follows every agent's status and decides which ones still wait for the person. */
export function followAgentNeeds(): () => void {
  const turns = new Map<string, string>()

  const read = (): void => {
    const state = useAppStore.getState()
    const before = useAgentNeeds.getState()
    const needs = { ...before }
    let watched: Set<string> | undefined
    const isWatched = (paneKey: string): boolean => {
      watched ??=
        isOrcaWindowForegroundFocused() && !glideboxSetting<boolean>('attention.focused')
          ? agentsInFocusedSplit()
          : new Set()
      return watched.has(paneKeyTabId(paneKey) ?? '')
    }
    for (const [paneKey, entry] of state.agentStatusByPaneKey.entries()) {
      // A row restored at launch says nothing until its host confirms it.
      if (entry.restoredUnconfirmed) {
        continue
      }
      const { need, turn } = readAgentNeed(entry)
      const previous = turns.get(paneKey)
      if (previous === turn) {
        continue
      }
      turns.set(paneKey, turn)
      // An agent met for the first time may have finished, and been read, before this window opened.
      const isOldNews =
        previous === undefined &&
        !isAgentSubjectUnread(
          {
            liveTurns: state.agentStatusByPaneKey,
            acknowledgedTurnStartedAt: state.acknowledgedAgentsByPaneKey
          },
          paneKey
        )
      if (need && !isOldNews && !isWatched(paneKey)) {
        needs[paneKey] = need
      } else {
        delete needs[paneKey]
      }
    }
    for (const paneKey of turns.keys()) {
      if (!state.agentStatusByPaneKey.has(paneKey)) {
        turns.delete(paneKey)
        delete needs[paneKey]
      }
    }
    const keys = Object.keys(needs)
    if (
      keys.length !== Object.keys(before).length ||
      keys.some((key) => needs[key] !== before[key])
    ) {
      useAgentNeeds.setState(needs, true)
    }
  }

  const onKey = (event: KeyboardEvent): void => {
    if (!['Meta', 'Control', 'Alt', 'Shift'].includes(event.key)) {
      markFocusedSplitSeen()
    }
  }
  const onPointer = (event: PointerEvent): void => {
    // A click that moves to another split is noticed by AttentionRing instead.
    if (
      event.target instanceof Element &&
      event.target.closest('[data-split-tree], [data-retained-pane-host]')
    ) {
      markFocusedSplitSeen()
    }
  }
  read()
  const stopReading = subscribeAppStoreKeys(['agentStatusByPaneKey'], read)
  addAppKeyListener('keydown', onKey)
  window.addEventListener('pointerdown', onPointer, { passive: true })
  return () => {
    stopReading()
    removeAppKeyListener('keydown', onKey)
    window.removeEventListener('pointerdown', onPointer)
  }
}
