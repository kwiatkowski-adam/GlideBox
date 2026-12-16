import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Ellipsis, PanelRight } from 'lucide-react'
import { SYNC_FIT_PANES_EVENT } from '@/constants/terminal'
import {
  isFileBrowserShell,
  pathSteps,
  REPORT_AGAIN_MESSAGE
} from '../../../../shared/glidebox/file-browser'
import { useAppStoreEntry } from '@/store/use-app-store-keys'
import { useGlideboxSetting } from '../glidebox-store'
import { useFileMenu } from './file-actions'
import { goToInFileBrowser, tellFileBrowser, useFileBrowsers } from './file-browser-tabs'
import { togglePreview } from './file-browser-osc'
import { FilePreview, Note } from './FilePreview'

// Below this width a list and a preview side by side are both too narrow to read.
const SIDE_BY_SIDE_WIDTH = 720
const REPORT_WAIT_MS = 1500

type Props = { tabId: string; worktreeId: string; children: React.ReactNode }

/** Puts the path bar and the live preview around a file browser tab; any other terminal stays as it is. */
export function FileBrowserFrame(props: Props): React.JSX.Element {
  const isFileBrowser = useAppStoreEntry('tabsByWorktree', props.worktreeId, (tabs) =>
    isFileBrowserShell(tabs?.find((tab) => tab.id === props.tabId)?.shellOverride)
  )
  return isFileBrowser ? <Frame {...props} /> : <>{props.children}</>
}

function Frame({ tabId, worktreeId, children }: Props): React.JSX.Element {
  const shown = useFileBrowsers((state) => state[tabId])
  const running = useAppStoreEntry('ptyIdsByTabId', tabId, (ptyIds) => Boolean(ptyIds?.length))
  const placement = useGlideboxSetting<string>('files.preview')
  const savedSize = useGlideboxSetting<number>('files.previewSize')
  const [dragged, setDragged] = useState<number | null>(null)
  const [wide, setWide] = useState(true)
  const bodyRef = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const body = bodyRef.current
    if (!body) {
      return
    }
    const observer = new ResizeObserver(([entry]) => {
      // A hidden tab measures zero, which says nothing about its shape.
      if (entry.contentRect.width > 0) {
        setWide(entry.contentRect.width >= SIDE_BY_SIDE_WIDTH)
      }
    })
    observer.observe(body)
    return () => observer.disconnect()
  }, [])

  // A reloaded window draws the old screen but never saw what was highlighted on it.
  const known = shown !== undefined
  useEffect(() => {
    if (!running || known) {
      return
    }
    const timer = setTimeout(() => tellFileBrowser(tabId, REPORT_AGAIN_MESSAGE), REPORT_WAIT_MS)
    return () => clearTimeout(timer)
  }, [known, running, tabId])

  const beside = placement === 'right' || (placement === 'auto' && wide)
  const size = dragged ?? savedSize
  useLayoutEffect(() => {
    window.dispatchEvent(new Event(SYNC_FIT_PANES_EVENT))
  }, [beside, placement, size])

  const startDrag = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      const body = bodyRef.current?.getBoundingClientRect()
      if (!body) {
        return
      }
      event.currentTarget.setPointerCapture(event.pointerId)
      const handle = event.currentTarget
      let next = savedSize
      const move = (at: PointerEvent): void => {
        const part = beside
          ? (body.right - at.clientX) / body.width
          : (body.bottom - at.clientY) / body.height
        next = Math.round(Math.min(80, Math.max(20, part * 100)))
        setDragged(next)
      }
      const end = (): void => {
        handle.removeEventListener('pointermove', move)
        void window.api.glidebox
          ?.patch({ 'files.previewSize': next })
          .finally(() => setDragged(null))
      }
      handle.addEventListener('pointermove', move)
      handle.addEventListener('lostpointercapture', end, { once: true })
    },
    [beside, savedSize]
  )

  const steps = shown ? pathSteps(shown.folder) : []
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col bg-background" data-glidebox-file-browser>
      <div className="flex h-8 shrink-0 items-center gap-1 border-b px-2 text-xs text-muted-foreground">
        {/* Reversed so a long path keeps its end, where the user is, in view. */}
        <div className="flex min-w-0 flex-1 flex-row-reverse justify-end overflow-hidden whitespace-nowrap">
          {steps.toReversed().map((step, i) => (
            <button
              key={step.path}
              type="button"
              className={`shrink-0 rounded px-1 py-0.5 hover:bg-accent hover:text-foreground ${i === 0 ? 'text-foreground' : ''}`}
              onClick={() => goToInFileBrowser(tabId, step.path)}
            >
              {step.path === '/' ? '/' : `${step.name}${i === 0 ? '' : ' /'}`}
            </button>
          ))}
        </div>
        <BarButton
          label="Actions for the highlighted file (Space)"
          disabled={!shown}
          onClick={(event) => {
            const { left, bottom } = event.currentTarget.getBoundingClientRect()
            const path = shown?.path
            useFileMenu.setState({
              menu: {
                worktreeId,
                browserTabId: tabId,
                paths: shown?.selected?.length ? shown.selected : [path ?? shown?.folder ?? '/'],
                directory: shown?.selected?.length ? false : !path || shown?.directory === true,
                x: left,
                y: bottom
              }
            })
          }}
        >
          <Ellipsis className="size-3.5" />
        </BarButton>
        <BarButton
          label={placement === 'off' ? 'Show preview (f)' : 'Hide preview (f)'}
          pressed={placement !== 'off'}
          onClick={togglePreview}
        >
          <PanelRight className="size-3.5" />
        </BarButton>
      </div>
      <div
        ref={bodyRef}
        className={`flex min-h-0 min-w-0 flex-1 ${beside ? 'flex-row' : 'flex-col'}`}
      >
        {/* superfile answers the right click with the file's own menu instead of the terminal's. */}
        <div
          className="relative min-h-0 min-w-0 flex-1"
          onContextMenuCapture={(event) => {
            event.preventDefault()
            event.stopPropagation()
          }}
        >
          {children}
        </div>
        {placement === 'off' ? null : (
          <>
            <div
              role="separator"
              aria-label="Resize preview"
              aria-orientation={beside ? 'vertical' : 'horizontal'}
              className={`relative z-10 shrink-0 bg-border after:absolute ${
                beside
                  ? 'w-px cursor-col-resize after:inset-y-0 after:-inset-x-1'
                  : 'h-px cursor-row-resize after:inset-x-0 after:-inset-y-1'
              }`}
              onPointerDown={startDrag}
            />
            <div
              className="min-h-0 min-w-0 shrink-0 overflow-hidden"
              style={{ flexBasis: `${size}%` }}
            >
              {shown?.path && !shown.directory ? (
                <FilePreview path={shown.path} />
              ) : (
                <div className="flex h-full items-center justify-center">
                  <Note>{shown ? 'Highlight a file to preview it.' : 'Starting…'}</Note>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  )
}

function BarButton({
  label,
  pressed,
  ...props
}: React.ComponentProps<'button'> & { label: string; pressed?: boolean }): React.JSX.Element {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={pressed}
      className="shrink-0 rounded p-1 hover:bg-accent hover:text-foreground disabled:opacity-40 aria-pressed:text-foreground"
      {...props}
    />
  )
}
