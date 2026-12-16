import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { FILE_KEYS } from './file-browser-keys'
import { patchFileBrowser, type FileBrowserState } from './file-browser-state'
import { focusFileList } from './file-list-focus'

type Hint = readonly [key: string, label: string, inGallery?: string]

const SELECT_HINTS: readonly Hint[] = [
  ['↵', 'Mark'],
  ['Esc', 'Done']
]

const HINTS: readonly Hint[] = [
  ['←', 'Back', '⌫'],
  ['→', 'Open', '↵'],
  ['Space', 'Actions'],
  ['/', 'Search'],
  ['f', 'Preview'],
  ['?', 'All keys']
]

export function FileKeyBar({
  state,
  position,
  total,
  gallery,
  narrow
}: {
  state: FileBrowserState
  position: number
  total: number
  gallery: boolean
  narrow: boolean
}): React.JSX.Element {
  return (
    <div className="gbf-keys">
      {(state.selecting ? SELECT_HINTS : HINTS.slice(0, narrow ? 3 : HINTS.length)).map(
        ([key, label, inGallery]) => (
          <span key={label}>
            <kbd>{gallery ? (inGallery ?? key) : key}</kbd>
            {label}
          </span>
        )
      )}
      <em>
        {state.marked.length > 0
          ? `${state.marked.length} selected`
          : state.selecting
            ? 'Select mode'
            : total > 0
              ? `${position} of ${total}`
              : ''}
      </em>
    </div>
  )
}

export function FileKeysDialog({ tabId }: { tabId: string }): React.JSX.Element {
  return (
    <Dialog open onOpenChange={(open) => !open && patchFileBrowser(tabId, { dialog: null })}>
      <DialogContent
        className="sm:max-w-3xl"
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          focusFileList(tabId)
        }}
      >
        <DialogHeader>
          <DialogTitle>File browser keys</DialogTitle>
          <DialogDescription>
            Hold Shift with an arrow to select a range. Cmd-click and Shift-click do the same with
            the mouse.
          </DialogDescription>
        </DialogHeader>
        <div className="gbf-key-list scrollbar-sleek">
          <div>
            {FILE_KEYS.map(({ group, keys }) => (
              <section key={group}>
                <h4>{group}</h4>
                {keys.map(({ command, show, label }) => (
                  <p key={command}>
                    <span>
                      {show.map((key) => (
                        <kbd key={key}>{key}</kbd>
                      ))}
                    </span>
                    {label}
                  </p>
                ))}
              </section>
            ))}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
