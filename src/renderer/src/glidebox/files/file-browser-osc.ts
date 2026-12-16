import type { IDisposable, Terminal } from '@xterm/xterm'
import { FILE_BROWSER_OSC, parseFileBrowserEvent } from '../../../../shared/glidebox/file-browser'
import { guardParserHandler } from '@/components/terminal-pane/emulation/terminal-parser-handler-guard'
import { useFileMenu } from './file-actions'
import { isFileBrowserTab, openFilesInGlidebox, useFileBrowsers } from './file-browser-tabs'
import { glideboxSetting } from '../glidebox-store'

/** Listens to a file browser tab's superfile. Any other terminal prints these sequences for nothing. */
export function followFileBrowser(args: {
  terminal: Terminal
  tabId: string
  worktreeId: string
  isReplaying: () => boolean
}): IDisposable | null {
  const { terminal, tabId, worktreeId, isReplaying } = args
  if (!isFileBrowserTab(worktreeId, tabId)) {
    return null
  }
  return terminal.parser.registerOscHandler(
    FILE_BROWSER_OSC,
    guardParserHandler('glidebox-files', (data) => {
      const event = parseFileBrowserEvent(data)
      if (!event) {
        return true
      }
      useFileBrowsers.setState({ [tabId]: event })
      const paths = event.selected?.length ? event.selected : event.path ? [event.path] : []
      // Old output is drawn again when a window reloads; what was pressed then must not run again.
      if (isReplaying() || event.event === 'focus') {
        return true
      }
      if (event.event === 'open' && paths.length > 0) {
        void openFilesInGlidebox(worktreeId, paths, tabId)
      } else if (event.event === 'menu') {
        const screen = terminal.element?.querySelector('.xterm-screen')?.getBoundingClientRect()
        useFileMenu.setState({
          menu: {
            worktreeId,
            browserTabId: tabId,
            // An empty folder has nothing highlighted, so the menu is about the folder.
            paths: paths.length > 0 ? paths : [event.folder],
            directory: paths.length === 0 || (paths.length === 1 && event.directory === true),
            x: (screen?.left ?? 0) + ((event.column + 2) * (screen?.width ?? 0)) / terminal.cols,
            y: (screen?.top ?? 0) + ((event.row + 1) * (screen?.height ?? 0)) / terminal.rows
          }
        })
      } else if (event.event === 'preview') {
        togglePreview()
      }
      return true
    })
  )
}

let shownAs = 'auto'

export function togglePreview(): void {
  const now = glideboxSetting<string>('files.preview')
  if (now !== 'off') {
    shownAs = now
  }
  void window.api.glidebox?.patch({ 'files.preview': now === 'off' ? shownAs : 'off' })
}
