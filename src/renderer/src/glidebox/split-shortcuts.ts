import type { KeybindingActionId } from '../../../shared/keybindings/types'
import {
  SPLIT_COMMANDS,
  type SplitActionId,
  type SplitCommand
} from '../../../shared/glidebox/split-keybindings'
import { SPLIT_DIRECTIONS, type SplitDirection } from '../../../shared/glidebox/split-layout'
import {
  equalizeSplits,
  focusedSplit,
  focusSplit,
  moveActiveTab,
  moveDivider,
  openSplit,
  showsTerminal,
  swapSplit
} from './split-actions'
import { requestPanesToSplits } from './panes-to-splits'
import { toggleTurnPicker } from './turn-into'

type Run = (place: NonNullable<ReturnType<typeof focusedSplit>>) => void

const RUN: Record<SplitCommand, (direction: SplitDirection) => Run> = {
  focus: (direction) => (place) => focusSplit(place, direction),
  moveTab: (direction) => (place) => moveActiveTab(place, direction),
  swap: (direction) => (place) => swapSplit(place, direction),
  resize: (direction) => (place) => moveDivider(place, direction),
  newTerminal: (direction) => (place) => openSplit(place, direction, 'terminal'),
  newBrowser: (direction) => (place) => openSplit(place, direction, 'browser'),
  newMarkdown: (direction) => (place) => openSplit(place, direction, 'markdown'),
  newFiles: (direction) => (place) => openSplit(place, direction, 'files'),
  newGit: (direction) => (place) => openSplit(place, direction, 'git'),
  newBrain: (direction) => (place) => openSplit(place, direction, 'brain')
}

const ACTIONS: readonly (readonly [SplitActionId, Run])[] = [
  ['split.left', (place) => openSplit(place, 'left')],
  ['split.up', (place) => openSplit(place, 'up')],
  ['split.equalize', equalizeSplits],
  ['split.turnInto', toggleTurnPicker],
  ['split.panesToSplits', requestPanesToSplits],
  ...(Object.keys(SPLIT_COMMANDS) as SplitCommand[]).flatMap((command) =>
    SPLIT_DIRECTIONS.map(
      (direction) => [`split.${command}.${direction}`, RUN[command](direction)] as const
    )
  )
]

/** Runs the split shortcut a key press matches; false leaves the key alone. */
export function handleSplitShortcut(args: {
  event: KeyboardEvent
  worktreeId: string
  inTerminal: boolean
  matches: (actionId: KeybindingActionId) => boolean
}): boolean {
  const { event, worktreeId, matches } = args
  const place = focusedSplit(worktreeId)
  // Why both: just after a split opens, the keys still land in the terminal that was left.
  const inTerminal = args.inTerminal && place !== null && showsTerminal(place)
  const found =
    ACTIONS.find(([id]) => matches(id)) ??
    // A terminal answers these two itself, because it knows the folder the new one starts in.
    (inTerminal
      ? undefined
      : (
          [
            ['terminal.splitRight', (place: Parameters<Run>[0]) => openSplit(place, 'right')],
            ['terminal.splitDown', (place: Parameters<Run>[0]) => openSplit(place, 'down')]
          ] as const
        ).find(([id]) => matches(id)))
  if (!found) {
    return false
  }
  event.preventDefault()
  event.stopImmediatePropagation()
  const [id, run] = found
  // Only a divider keeps moving while its keys are held.
  if (place && (!event.repeat || id.startsWith('split.resize.'))) {
    run(place)
  }
  return true
}
