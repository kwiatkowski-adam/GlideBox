import { describe, expect, it } from 'vitest'
import {
  WS,
  build,
  testContext
} from '../workspace-layout/commands/workspace-layout-command.test-fixture'
import type { LayoutCommand } from '../workspace-layout/workspace-layout-command-types'
import { applyLayoutCommand } from '../workspace-layout/workspace-layout-commands'
import { layoutAfterDrop, splitRects, type SplitDrop } from './split-layout'

// Two tabs in one split, beside two stacked splits with one tab each.
function workspace() {
  const context = testContext()
  const create: LayoutCommand = { type: 'createTerminalTab', workspace: WS }
  const { model: tabs } = build(context, [create, create, create, create])
  const { id, tabOrder } = tabs.workspaces[WS]!.groups[0]!
  const { model: columns } = build(
    context,
    [
      {
        type: 'splitGroup',
        workspace: WS,
        tabId: tabOrder[2]!,
        besideGroupId: id,
        direction: 'right'
      }
    ],
    tabs
  )
  const right = columns.workspaces[WS]!.groups.at(-1)!.id
  const { model } = build(
    context,
    [
      {
        type: 'splitGroup',
        workspace: WS,
        tabId: tabOrder[3]!,
        besideGroupId: right,
        direction: 'down'
      }
    ],
    columns
  )
  return { context, model, held: model.workspaces[WS]! }
}

const round = (value: number): number => Math.round(value * 1e6) / 1e6

describe('a tab drop', () => {
  it('lands exactly where the live preview drew it, for every split, side and edge', () => {
    const { context, model, held } = workspace()
    const layout = held.groupLayout!
    let compared = 0
    for (const source of held.groups) {
      const tabId = source.tabOrder[0]!
      const isOnlyTab = source.tabOrder.length === 1
      for (const { id: groupId } of held.groups) {
        for (const zone of ['left', 'right', 'up', 'down', 'center'] as const) {
          for (const edgeShare of zone === 'center' ? [undefined] : [undefined, 0.33]) {
            const ownSplit = source.id === groupId && edgeShare === undefined
            if (ownSplit && (isOnlyTab || zone === 'center')) {
              continue
            }
            const drop: SplitDrop = { groupId, zone, edgeShare }
            const command: LayoutCommand =
              zone === 'center'
                ? { type: 'moveTab', workspace: WS, tabId, toGroupId: groupId, index: 0 }
                : {
                    type: 'splitGroup',
                    workspace: WS,
                    tabId,
                    besideGroupId: groupId,
                    direction: zone,
                    edgeShare
                  }
            const done = applyLayoutCommand(model, command, context)
            if (!done.ok) {
              throw new Error(`${done.code}: ${JSON.stringify(command)}`)
            }
            const after = done.model.workspaces[WS]!
            const holder = after.groups.find((group) => group.tabOrder.includes(tabId))!.id
            const predicted = layoutAfterDrop(layout, { groupId: source.id, isOnlyTab }, drop)
            const shape = (rects: ReturnType<typeof splitRects>, holds: string) =>
              [...rects].map(([id, rect]) => [
                id === holds ? 'the tab' : id,
                Object.values(rect).map(round)
              ])
            expect(shape(splitRects(predicted.layout), predicted.heldBy)).toEqual(
              shape(splitRects(after.groupLayout!), holder)
            )
            compared++
          }
        }
      }
    }
    expect(compared).toBeGreaterThan(50)
  })

  it('takes its share of the whole side, and is refused when there is nothing to move aside', () => {
    const { context, model, held } = workspace()
    const [multi] = held.groups
    const atEdge = (from: typeof model, tabId: string) =>
      applyLayoutCommand(
        from,
        {
          type: 'splitGroup',
          workspace: WS,
          tabId,
          besideGroupId: multi!.id,
          direction: 'down',
          edgeShare: 0.25
        },
        context
      )
    const done = atEdge(model, multi!.tabOrder[0]!)
    const after = done.ok ? done.model.workspaces[WS]! : null
    expect(after?.groupLayout).toMatchObject({ direction: 'vertical', ratio: 0.75 })
    expect(splitRects(after!.groupLayout!).get(after!.groups.at(-1)!.id)).toEqual({
      left: 0,
      right: 1,
      top: 0.75,
      bottom: 1
    })
    expect(after!.groups.flatMap((group) => group.tabOrder).toSorted()).toEqual(
      held.groups.flatMap((group) => group.tabOrder).toSorted()
    )

    const { model: single } = build(context, [{ type: 'createTerminalTab', workspace: WS }])
    const only = single.workspaces[WS]!.groups[0]!
    expect(
      applyLayoutCommand(
        single,
        {
          type: 'splitGroup',
          workspace: WS,
          tabId: only.tabOrder[0]!,
          besideGroupId: only.id,
          direction: 'left',
          edgeShare: 0.25
        },
        context
      ).ok
    ).toBe(false)
  })

  it('leaves the gap between splits out of both sides', () => {
    const rects = splitRects(
      {
        type: 'split',
        direction: 'horizontal',
        ratio: 0.25,
        first: { type: 'leaf', groupId: 'a' },
        second: { type: 'leaf', groupId: 'b' }
      },
      { left: 100, top: 0, right: 510, bottom: 50 },
      10
    )
    expect(rects.get('a')).toEqual({ left: 100, top: 0, right: 200, bottom: 50 })
    expect(rects.get('b')).toEqual({ left: 210, top: 0, right: 510, bottom: 50 })
  })
})
