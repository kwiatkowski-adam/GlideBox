import { Bot, Eye, FolderOpen, FolderSearch, SquareTerminal } from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuShortcut,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { ContextMenuItem } from '@/components/ui/context-menu'
import { focusFileList } from './file-list-focus'
import {
  FILE_ACTIONS,
  OUTSIDE_FILE_ACTIONS,
  runFileAction,
  useFileMenu,
  type FileAction,
  type FileTarget
} from './file-actions'

const ICONS: Record<FileAction, typeof Eye> = {
  preview: Eye,
  agent: Bot,
  finder: FolderOpen,
  terminal: SquareTerminal,
  browser: FolderSearch
}

// The menu opens from a key the terminal handled, so it does not know to highlight its first row itself.
const highlight = (row: HTMLElement | null): void => {
  requestAnimationFrame(() => row?.focus())
}

/** The window Space opens on the highlighted file: arrows and Enter, or 1 to 4. */
export function FileActionsMenuHost(): React.JSX.Element | null {
  const menu = useFileMenu((state) => state.menu)
  if (!menu) {
    return null
  }
  const close = (): void => {
    useFileMenu.setState({ menu: null })
    if (menu.browserTabId) {
      focusFileList(menu.browserTabId)
    }
  }
  const run = (action: FileAction): void => {
    close()
    runFileAction(action, menu, menu)
  }
  const name = menu.paths[0].split('/').pop() || '/'
  return (
    <DropdownMenu open modal={false} onOpenChange={(open) => !open && close()}>
      <DropdownMenuTrigger asChild>
        <button
          aria-hidden
          tabIndex={-1}
          className="pointer-events-none fixed size-px opacity-0"
          style={{ left: menu.x, top: menu.y }}
        />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        sideOffset={4}
        className="min-w-[240px]"
        data-glidebox-file-menu
        onKeyDown={(event) => {
          const action = FILE_ACTIONS[Number(event.key) - 1]
          if (action) {
            event.preventDefault()
            run(action.id)
          }
        }}
        onCloseAutoFocus={(event) => event.preventDefault()}
      >
        <DropdownMenuLabel>
          <span className="block max-w-[320px] truncate">
            {menu.paths.length > 1 ? `${menu.paths.length} files` : name}
          </span>
        </DropdownMenuLabel>
        {FILE_ACTIONS.map(({ id, label }, i) => {
          const Icon = ICONS[id]
          return (
            <DropdownMenuItem
              key={id}
              ref={i === 0 ? highlight : undefined}
              onSelect={() => run(id)}
            >
              <Icon />
              {id === 'preview' && menu.directory ? 'Go into folder' : label}
              <DropdownMenuShortcut>{i + 1}</DropdownMenuShortcut>
            </DropdownMenuItem>
          )
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** The same actions as rows of a right-click menu that already exists for a file. */
export function FileActionItems({
  omit,
  ...target
}: FileTarget & { omit?: FileAction }): React.JSX.Element {
  const actions = target.browserTabId ? FILE_ACTIONS : OUTSIDE_FILE_ACTIONS
  return (
    <>
      {actions
        .filter(({ id }) => id !== omit && !(id === 'preview' && target.directory))
        .map(({ id, label }) => {
          const Icon = ICONS[id]
          return (
            <ContextMenuItem
              key={id}
              onSelect={(event) => {
                const row = event.currentTarget
                const { left, top } =
                  row instanceof HTMLElement ? row.getBoundingClientRect() : { left: 0, top: 0 }
                runFileAction(id, target, { x: left, y: top })
              }}
            >
              <Icon />
              {label}
            </ContextMenuItem>
          )
        })}
    </>
  )
}
