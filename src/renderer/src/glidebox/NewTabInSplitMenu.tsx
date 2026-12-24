import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Brain,
  Columns2,
  FileText,
  Folder,
  GitBranch,
  Globe,
  LayoutGrid,
  RefreshCw,
  SplitSquareHorizontal,
  SquareTerminal
} from 'lucide-react'
import * as Context from '@/components/ui/context-menu'
import * as Dropdown from '@/components/ui/dropdown-menu'
import { useOptionalShortcutLabel } from '@/lib/keyboard/useShortcutLabel'
import { useAppStore } from '@/store/index'
import type { SplitDirection } from '../../../shared/glidebox/split-layout'
import { brainIsHere } from './brain/brain-tabs'
import { hasTerminalPanes, requestPanesToSplits } from './panes-to-splits'
import { openSplit, tabsIn, type NewSplitContent, type Place } from './split-actions'
import { canTurn, turnInto, turnTypes } from './turn-into'
import { TURN_ICONS } from './TurnIntoPicker'

const CONTENT: readonly [NewSplitContent, string, typeof Globe][] = [
  ['terminal', 'Terminal', SquareTerminal],
  ['browser', 'Browser', Globe],
  ['files', 'File browser', Folder],
  ['git', 'Git', GitBranch],
  ['brain', 'Brain', Brain],
  ['markdown', 'Markdown file', FileText],
  ['chooser', 'Choose there', LayoutGrid]
]
const SIDES: readonly [SplitDirection, string, typeof Globe][] = [
  ['right', 'Right', ArrowRight],
  ['left', 'Left', ArrowLeft],
  ['down', 'Below', ArrowDown],
  ['up', 'Above', ArrowUp]
]

const PARTS = {
  context: {
    Item: Context.ContextMenuItem,
    Sub: Context.ContextMenuSub,
    Trigger: Context.ContextMenuSubTrigger,
    Content: Context.ContextMenuSubContent,
    Shortcut: Context.ContextMenuShortcut
  },
  dropdown: {
    Item: Dropdown.DropdownMenuItem,
    Sub: Dropdown.DropdownMenuSub,
    Trigger: Dropdown.DropdownMenuSubTrigger,
    Content: Dropdown.DropdownMenuSubContent,
    Shortcut: Dropdown.DropdownMenuShortcut
  }
}

/** Puts another type in a tab's place. Without `tabId` it is the tab the split shows. */
function TurnIntoMenu({
  place,
  tabId,
  kind
}: {
  place: Place
  tabId: string | undefined
  kind: keyof typeof PARTS
}): React.JSX.Element | null {
  const { Item, Sub, Trigger, Content, Shortcut } = PARTS[kind]
  const keys = useOptionalShortcutLabel('split.turnInto')
  const { tabs, active } = tabsIn(place)
  const tab = tabId ? tabs.find(({ id }) => id === tabId) : active
  if (!tab || !canTurn(tab)) {
    return null
  }
  return (
    <Sub>
      <Trigger className="[&>svg:last-child]:size-3.5">
        <RefreshCw className="size-3.5 shrink-0" />
        Turn Into
        {keys && tab === active ? <Shortcut>{keys}</Shortcut> : null}
      </Trigger>
      <Content className="whitespace-nowrap">
        {turnTypes(place.worktreeId, tab)
          .filter(({ now }) => !now)
          .map(({ type, label }) => {
            const Icon = TURN_ICONS[type]
            return (
              <Item key={type} onSelect={() => turnInto(place, tab, type)}>
                <Icon className="size-3.5 shrink-0" />
                {label}
              </Item>
            )
          })}
      </Content>
    </Sub>
  )
}

/** Any tab type on any side of a split. Rendered in a tab's context menu and in the split's own menu. */
export function NewTabInSplitMenu({
  groupId,
  tabId,
  kind
}: {
  groupId: string
  /** The tab whose menu this is; the split's own menu has none. */
  tabId?: string
  kind: keyof typeof PARTS
}): React.JSX.Element {
  const { Item, Sub, Trigger, Content } = PARTS[kind]
  const worktreeId = Object.entries(useAppStore.getState().groupsByWorktree).find(([, groups]) =>
    groups.some((group) => group.id === groupId)
  )?.[0]
  const place = worktreeId ? { worktreeId, groupId } : null
  return (
    <>
      {place ? <TurnIntoMenu place={place} tabId={tabId} kind={kind} /> : null}
      <Sub>
        <Trigger disabled={!place} className="[&>svg:last-child]:size-3.5">
          <SplitSquareHorizontal className="size-3.5 shrink-0" />
          New Tab in Split
        </Trigger>
        <Content className="whitespace-nowrap">
          {CONTENT.filter(([content]) => content !== 'brain' || brainIsHere()).map(
            ([content, label, Icon]) => (
              <Sub key={content}>
                <Trigger className="[&>svg:last-child]:size-3.5">
                  <Icon className="size-3.5 shrink-0" />
                  {label}
                </Trigger>
                <Content>
                  {SIDES.map(([direction, side, Arrow]) => (
                    <Item
                      key={direction}
                      onSelect={() => {
                        if (place) {
                          openSplit(place, direction, content)
                        }
                      }}
                    >
                      <Arrow className="size-3.5 shrink-0" />
                      {side}
                    </Item>
                  ))}
                </Content>
              </Sub>
            )
          )}
        </Content>
      </Sub>
      {place && hasTerminalPanes(place.worktreeId, groupId) ? (
        <Item onSelect={() => requestPanesToSplits(place)}>
          <Columns2 className="size-3.5 shrink-0" />
          Turn Panes into Splits
        </Item>
      ) : null}
    </>
  )
}
