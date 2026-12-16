import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Columns2,
  FileText,
  Folder,
  Globe,
  LayoutGrid,
  SplitSquareHorizontal,
  SquareTerminal
} from 'lucide-react'
import * as Context from '@/components/ui/context-menu'
import * as Dropdown from '@/components/ui/dropdown-menu'
import { useAppStore } from '@/store/index'
import type { SplitDirection } from '../../../shared/glidebox/split-layout'
import { hasTerminalPanes, requestPanesToSplits } from './panes-to-splits'
import { openSplit, type NewSplitContent } from './split-actions'

const CONTENT: readonly [NewSplitContent, string, typeof Globe][] = [
  ['terminal', 'Terminal', SquareTerminal],
  ['browser', 'Browser', Globe],
  ['files', 'File browser', Folder],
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
    Content: Context.ContextMenuSubContent
  },
  dropdown: {
    Item: Dropdown.DropdownMenuItem,
    Sub: Dropdown.DropdownMenuSub,
    Trigger: Dropdown.DropdownMenuSubTrigger,
    Content: Dropdown.DropdownMenuSubContent
  }
}

/** Any tab type on any side of a split. Rendered in a tab's context menu and in the split's own menu. */
export function NewTabInSplitMenu({
  groupId,
  kind
}: {
  groupId: string
  kind: keyof typeof PARTS
}): React.JSX.Element {
  const { Item, Sub, Trigger, Content } = PARTS[kind]
  const worktreeId = Object.entries(useAppStore.getState().groupsByWorktree).find(([, groups]) =>
    groups.some((group) => group.id === groupId)
  )?.[0]
  const place = worktreeId ? { worktreeId, groupId } : null
  return (
    <>
      <Sub>
        <Trigger disabled={!place} className="[&>svg:last-child]:size-3.5">
          <SplitSquareHorizontal className="size-3.5 shrink-0" />
          New Tab in Split
        </Trigger>
        <Content className="whitespace-nowrap">
          {CONTENT.map(([content, label, Icon]) => (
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
          ))}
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
