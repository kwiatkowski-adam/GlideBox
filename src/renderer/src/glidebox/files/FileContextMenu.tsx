import {
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuLabel,
  ContextMenuSeparator,
  ContextMenuShortcut
} from '@/components/ui/context-menu'
import { readPins } from '../../../../shared/glidebox/file-browser'
import { useGlideboxSetting } from '../glidebox-store'
import { runFileCommand, togglePin, type FileBrowserTab } from './file-browser-commands'
import type { FileCommand } from './file-browser-keys'
import { fileBrowser } from './file-browser-state'
import { targets } from './file-search-results'
import { FileActionItems } from './FileActionsMenuHost'
import { countLabel, useFileClipboard } from './file-operations'
import { focusFileList } from './file-list-focus'

/** What was right-clicked: files in the list, the folder behind them, or a place. */
export type MenuTarget = 'files' | 'folder' | { place: string }

const TAKES_KEYBOARD = new Set<FileCommand>(['newFile', 'newFolder', 'rename', 'trash'])

export function FileContextMenu({
  tab,
  target
}: {
  tab: FileBrowserTab
  target: MenuTarget
}): React.JSX.Element {
  const { tabId, worktreeId } = tab
  const pins = readPins(useGlideboxSetting<string>('files.pinned'))
  const copied = useFileClipboard((state) => state.paths)
  const chosen = target === 'files' ? targets(tabId) : []
  const folder = typeof target === 'object' ? target.place : (fileBrowser(tabId)?.folder ?? '/')
  const paths = chosen.length > 0 ? chosen.map(({ path }) => path) : [folder]
  const directory = chosen.length === 0 || (chosen.length === 1 && chosen[0].directory)
  const row = (
    command: FileCommand,
    label: string,
    keys?: string,
    disabled = false
  ): React.JSX.Element => (
    <ContextMenuItem
      key={command}
      disabled={disabled}
      onSelect={() => {
        const run = (): void => runFileCommand(tab, command)
        if (TAKES_KEYBOARD.has(command)) {
          // After the menu has closed and given the keyboard back, or it would take it away again.
          setTimeout(run, 50)
        } else {
          run()
        }
      }}
    >
      {label}
      {keys ? <ContextMenuShortcut>{keys}</ContextMenuShortcut> : null}
    </ContextMenuItem>
  )
  const pin = (
    <ContextMenuItem onSelect={() => togglePin(paths[0])}>
      {pins.includes(paths[0]) ? 'Unpin' : 'Pin to places'}
      <ContextMenuShortcut>P</ContextMenuShortcut>
    </ContextMenuItem>
  )
  return (
    <ContextMenuContent
      className="min-w-[240px]"
      onCloseAutoFocus={(event) => {
        event.preventDefault()
        focusFileList(tabId, true)
      }}
    >
      {chosen.length > 1 ? <ContextMenuLabel>{countLabel(paths)}</ContextMenuLabel> : null}
      {target === 'files' ? row('open', 'Open', '↵') : null}
      {chosen.length === 1 && chosen[0].below ? row('enclosing', 'Go to its folder', '⌘↵') : null}
      <FileActionItems
        worktreeId={worktreeId}
        paths={paths}
        directory={directory}
        browserTabId={tabId}
        omit="preview"
      />
      {typeof target === 'object' ? (
        pin
      ) : (
        <>
          <ContextMenuSeparator />
          {row('newFile', 'New file', '⌃N')}
          {row('newFolder', 'New folder', '⌃⇧N')}
          <ContextMenuSeparator />
          {target === 'files' ? (
            <>
              {row('copy', 'Copy', '⌘C')}
              {row('cut', 'Cut', '⌘X')}
            </>
          ) : null}
          {row('paste', copied.length > 0 ? `Paste ${countLabel(copied)}` : 'Paste', '⌘V')}
          {row('copyPath', chosen.length > 1 ? 'Copy paths' : 'Copy path', '⌃P')}
          {target === 'files' ? row('rename', 'Rename', '⌃R', chosen.length !== 1) : null}
          {directory ? pin : null}
          {target === 'files' ? (
            <>
              <ContextMenuSeparator />
              {row('trash', 'Move to Trash', '⌘⌫')}
            </>
          ) : (
            row('selectAll', 'Select all', '⌘A')
          )}
        </>
      )}
    </ContextMenuContent>
  )
}
