import { useEffect, useRef, useState } from 'react'
import { Bot, FileText, Folder, GitBranch, Globe, Smartphone, SquareTerminal } from 'lucide-react'
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList
} from '@/components/ui/command'
import { getTabGroupBodyRect } from '@/components/tab-group/drag/tab-group-panel-split-target'
import { showSplit } from './split-actions'
import { turnInto, turnTypes, useTurnPicker, type TurnType } from './turn-into'

export const TURN_ICONS: Record<TurnType, typeof Globe> = {
  terminal: SquareTerminal,
  agent: Bot,
  browser: Globe,
  files: Folder,
  git: GitBranch,
  markdown: FileText,
  simulator: Smartphone
}

const WIDTH = 320
const HEIGHT = 362

const close = (): void => useTurnPicker.setState({ open: null })

/** The window the "Turn split into" shortcut opens in the middle of the focused split. */
export function TurnIntoPickerHost(): React.JSX.Element | null {
  const open = useTurnPicker((state) => state.open)
  return open ? <Picker key={open.tab.id} {...open} /> : null
}

function Picker({
  place,
  tab
}: NonNullable<ReturnType<typeof useTurnPicker.getState>['open']>): React.JSX.Element | null {
  const [rect] = useState(() => getTabGroupBodyRect(place.groupId, place.worktreeId))
  const [types] = useState(() => turnTypes(place.worktreeId, tab))
  const [query, setQuery] = useState('')
  const card = useRef<HTMLDivElement>(null)
  useEffect(() => {
    // A click or the keyboard going anywhere else means the user has moved on.
    const onElsewhere = (event: Event): void => {
      if (event.target instanceof Node && !card.current?.contains(event.target)) {
        close()
      }
    }
    window.addEventListener('pointerdown', onElsewhere, true)
    window.addEventListener('focusin', onElsewhere)
    window.addEventListener('resize', close)
    return () => {
      window.removeEventListener('pointerdown', onElsewhere, true)
      window.removeEventListener('focusin', onElsewhere)
      window.removeEventListener('resize', close)
    }
  }, [])
  if (!rect) {
    return null
  }
  const pick = (type: TurnType): void => {
    close()
    turnInto(place, tab, type)
  }
  const now = types.find((row) => row.now)
  const shown = types.filter(({ label }) =>
    label.toLowerCase().includes(query.trim().toLowerCase())
  )
  // As big as the split, or as the window when that is bigger, and always whole on screen.
  const room = (start: number, size: number, own: number, total: number): [number, number] => {
    const length = Math.max(size, own)
    return [Math.max(0, Math.min(start + (size - length) / 2, total - length)), length]
  }
  const [left, width] = room(rect.left, rect.width, WIDTH, window.innerWidth)
  const [top, height] = room(rect.top, rect.height, HEIGHT, window.innerHeight)
  return (
    <>
      <div
        aria-hidden
        className="fixed z-50 bg-background/60"
        style={{ left: rect.left, top: rect.top, width: rect.width, height: rect.height }}
      />
      <div
        className="pointer-events-none fixed z-50 flex items-center justify-center"
        style={{ left, top, width, height }}
      >
        <div
          ref={card}
          role="dialog"
          aria-label="Turn split into"
          data-glidebox-turn-into
          className="pointer-events-auto overflow-hidden rounded-lg border border-border bg-popover text-popover-foreground shadow-lg"
          style={{ width: WIDTH }}
        >
          <Command
            label="Turn split into"
            density="card"
            shouldFilter={false}
            loop
            className="h-auto [&_[cmdk-list]]:h-auto"
            onKeyDown={(event) => {
              const row = query === '' ? types[Number(event.key) - 1] : undefined
              if (event.key === 'Escape') {
                close()
                showSplit(place)
              } else if (row && !event.metaKey && !event.ctrlKey && !event.altKey) {
                if (!row.now) {
                  pick(row.type)
                }
              } else {
                return
              }
              event.preventDefault()
              event.stopPropagation()
            }}
          >
            <CommandInput
              autoFocus
              value={query}
              onValueChange={setQuery}
              placeholder={
                now ? `Turn this ${now.label.toLowerCase()} into` : 'Turn this split into'
              }
            />
            <CommandList>
              <CommandEmpty>No matches</CommandEmpty>
              <CommandGroup>
                {shown.map(({ type, label, now: current }) => {
                  const Icon = TURN_ICONS[type]
                  return (
                    <CommandItem
                      key={type}
                      value={type}
                      selection="palette"
                      disabled={current}
                      onSelect={() => pick(type)}
                    >
                      <Icon className="text-muted-foreground" />
                      <span className="min-w-0 flex-1 truncate">{label}</span>
                      <span className="text-xs text-muted-foreground">
                        {current
                          ? 'Now'
                          : query
                            ? ''
                            : types.findIndex((row) => row.type === type) + 1}
                      </span>
                    </CommandItem>
                  )
                })}
              </CommandGroup>
            </CommandList>
          </Command>
        </div>
      </div>
    </>
  )
}
