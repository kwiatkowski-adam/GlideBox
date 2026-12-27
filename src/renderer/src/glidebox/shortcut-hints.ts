import { displayedTabOrder } from '@/components/bots/bot-home-tab-order'
import { localizedKeybindingTitle } from '@/components/settings/shortcuts/keybinding-title-copy'
import { getVisibleWorktreeShortcutTargets } from '@/components/sidebar/worktree-list/listing/visible-worktrees'
import { terminalPaneCloseLabel } from '@/components/terminal-pane/layout/close/terminal-pane-close-affordance'
import { translate } from '@/i18n/i18n'
import {
  formatShortcutKeyComboDetails,
  type ShortcutKeyComboDetails
} from '@/lib/keyboard/useShortcutLabel'
import { useAppStore } from '@/store/index'
import { neighborSplit, SPLIT_DIRECTIONS } from '../../../shared/glidebox/split-layout'
import { getKeybindingDefinition } from '../../../shared/keybindings/definitions'
import type { KeybindingActionId } from '../../../shared/keybindings/types'
import { tabsIn } from './split-actions'

export type ShortcutHint = { label: string; combos: readonly ShortcutKeyComboDetails[] }

const HOVERABLE = 'button, [data-tab-id], [data-worktree-row-key]'

export const hintTargetOf = (target: EventTarget | null): HTMLElement | null =>
  target instanceof Element ? target.closest<HTMLElement>(HOVERABLE) : null

/** `digit` picks one key of a shortcut that stands for 1 to 9. */
function hint(id: KeybindingActionId, label?: string, digit?: number): ShortcutHint[] {
  const combos = formatShortcutKeyComboDetails(id, useAppStore.getState().keybindings)
  const definition = getKeybindingDefinition(id)
  if (combos.length === 0 || !definition) {
    return []
  }
  return [
    {
      label: label ?? localizedKeybindingTitle(definition),
      combos:
        digit === undefined
          ? combos
          : combos.map((combo) => ({ ...combo, keys: [...combo.keys.slice(0, -1), `${digit}`] }))
    }
  ]
}

const hints = (...ids: KeybindingActionId[]): ShortcutHint[] => ids.flatMap((id) => hint(id))

/** The split an element belongs to, and the way there when the keyboard is in another one. */
function splitOf(element: Element) {
  const strip = element.closest<HTMLElement>('[data-tab-group-strip-id]')
  const groupId = strip?.dataset.tabGroupStripId
  const worktreeId = strip?.dataset.worktreeId
  const state = useAppStore.getState()
  if (!groupId || !worktreeId) {
    return null
  }
  const focused = state.activeGroupIdByWorktree[worktreeId] ?? groupId
  const layout = state.layoutByWorktree[worktreeId]
  const direction =
    focused === groupId || !layout
      ? undefined
      : SPLIT_DIRECTIONS.find((side) => neighborSplit(layout, focused, side) === groupId)
  return {
    place: { worktreeId, groupId },
    isFocused: focused === groupId,
    wayThere: direction ? hint(`split.focus.${direction}`, 'Go to this split') : []
  }
}

type Split = NonNullable<ReturnType<typeof splitOf>>

function tabHints(tabElement: HTMLElement, { place, isFocused, wayThere }: Split): ShortcutHint[] {
  const { tabs, active } = tabsIn(place)
  const isThis = (tab: { id: string; entityId: string } | null | undefined): boolean =>
    !!tab && (tab.id === tabElement.dataset.tabId || tab.entityId === tabElement.dataset.tabId)
  if (isThis(active)) {
    return isFocused ? hints('tab.close', 'tab.rename', 'split.turnInto') : wayThere
  }
  const digit =
    displayedTabOrder(
      tabs.map(({ id }) => id),
      tabs,
      place.worktreeId
    ).indexOf(tabs.find(isThis)?.id ?? '') + 1
  const steps = active ? tabs.findIndex(isThis) - tabs.indexOf(active) : 0
  return [
    ...wayThere,
    ...(digit < 1 || digit > 9 ? [] : hint('tab.selectByIndex', 'Go to this tab', digit)),
    ...(isFocused && steps === 1 ? hint('tab.nextAllTypes', 'Next tab') : []),
    ...(isFocused && steps === -1 ? hint('tab.previousAllTypes', 'Previous tab') : [])
  ]
}

function workspaceHints(id: string | undefined): ShortcutHint[] {
  if (id === useAppStore.getState().activeWorktreeId) {
    return hints('workspace.rename', 'worktree.navigateUp', 'worktree.navigateDown')
  }
  const index = getVisibleWorktreeShortcutTargets().findIndex((target) => target.id === id)
  return index !== -1 && index < 9
    ? hint('workspace.selectByIndex', 'Go to this workspace', index + 1)
    : []
}

/** Buttons whose own tooltip names no shortcut. The rest already show theirs. */
function buttonHints(button: HTMLElement): ShortcutHint[] {
  const isNamed = (...names: string[]): boolean =>
    names.includes(button.getAttribute('aria-label') ?? '')
  if (button.matches('[data-workspace-board-trigger]')) {
    return hints('workspace.openBoard')
  }
  if (button.closest('.pane-title-bar[data-active-pane]')) {
    if (isNamed(translate('components.native-chat.toggle.showTerminal', 'Show terminal'))) {
      return hints('terminal.toggleNativeChat')
    }
    if (
      isNamed(
        translate(
          'auto.components.terminal.pane.TerminalContextMenu.20e565d865',
          'Split Terminal Right'
        )
      )
    ) {
      return hints('terminal.splitRight', 'terminal.splitDown', 'split.left', 'split.up')
    }
    return isNamed(terminalPaneCloseLabel(1, translate), terminalPaneCloseLabel(2, translate))
      ? hints('terminal.closePane')
      : []
  }
  if (isNamed(translate('browser.navigation.back', 'Back'))) {
    return hints('browser.back')
  }
  if (isNamed(translate('browser.navigation.forward', 'Forward'))) {
    return hints('browser.forward')
  }
  const split = splitOf(button)
  if (!split) {
    return []
  }
  const tab = button.closest<HTMLElement>('[data-tab-id]')
  if (tab) {
    return button.matches('[data-tab-close-button]') &&
      split.isFocused &&
      tab.dataset.active === 'true'
      ? hints('tab.close')
      : []
  }
  if (button.matches('[data-contextual-tour-target="tab-create-menu"]')) {
    return [
      ...split.wayThere,
      ...hints(
        'tab.newTerminal',
        'tab.newAgent',
        'tab.newBrowser',
        'tab.newMarkdown',
        'tab.reopenClosed'
      )
    ]
  }
  return button.matches('[data-pane-actions-menu-trigger]')
    ? [
        ...split.wayThere,
        ...hints(
          'terminal.splitRight',
          'terminal.splitDown',
          'split.left',
          'split.up',
          'split.equalize',
          'split.turnInto'
        )
      ]
    : []
}

export function shortcutHintsFor(element: HTMLElement): ShortcutHint[] {
  if (element.tagName === 'BUTTON') {
    return buttonHints(element)
  }
  if (element.dataset.tabId !== undefined) {
    const split = splitOf(element)
    return split ? tabHints(element, split) : []
  }
  return workspaceHints(element.dataset.worktreeId)
}
