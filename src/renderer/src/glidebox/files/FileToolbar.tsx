import { useState } from 'react'
import {
  ArrowLeft,
  ArrowUp,
  ChevronRight,
  Columns3,
  Image,
  LayoutGrid,
  List,
  PanelRight,
  Search,
  SlidersHorizontal,
  X
} from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { Slider } from '@/components/ui/slider'
import { useAppStore } from '@/store/index'
import {
  isInside,
  pathSteps,
  type FileOrder,
  type FileSort,
  type FileView
} from '../../../../shared/glidebox/file-browser'
import { useGlideboxSetting, useGlideboxStore } from '../glidebox-store'
import { runFileCommand, saveSetting, type FileBrowserTab } from './file-browser-commands'
import { goTo, patchFileBrowser, type FileBrowserState } from './file-browser-state'
import { focusFileList } from './file-list-focus'
import { reportFailure } from './file-browser-tabs'

const VIEWS: readonly { view: FileView; label: string; Icon: typeof List }[] = [
  { view: 'list', label: 'List (1)', Icon: List },
  { view: 'columns', label: 'Columns (2)', Icon: Columns3 },
  { view: 'gallery', label: 'Gallery (3)', Icon: LayoutGrid }
]

const SORTS: readonly { sort: FileSort; label: string }[] = [
  { sort: 'name', label: 'Name' },
  { sort: 'changed', label: 'Date changed' },
  { sort: 'size', label: 'Size' },
  { sort: 'kind', label: 'Kind' }
]

type Props = {
  tab: FileBrowserTab
  state: FileBrowserState
  view: FileView
  order: FileOrder & { hidden: boolean }
  home: string
  narrow: boolean
}

export function BarButton({
  label,
  ...props
}: React.ComponentProps<'button'> & { label: string }): React.JSX.Element {
  return (
    <button
      type="button"
      tabIndex={-1}
      title={label}
      aria-label={label}
      className="gbf-button"
      {...props}
    />
  )
}

export function FileToolbar({ tab, state, view, order, home, narrow }: Props): React.JSX.Element {
  const { tabId } = tab
  const { folder, back, query } = state
  const preview = useGlideboxSetting<string>('files.preview') !== 'off'
  const steps = pathSteps(folder, home)
  const shown = narrow ? steps.slice(-2) : steps
  return (
    <div className="gbf-bar">
      {narrow ? null : (
        <BarButton
          label="Back to where you were"
          disabled={back.length === 0}
          onClick={() => runFileCommand(tab, 'back')}
        >
          <ArrowLeft />
        </BarButton>
      )}
      <BarButton
        label="Folder above (←)"
        disabled={folder === '/'}
        onClick={() => runFileCommand(tab, 'parent')}
      >
        <ArrowUp />
      </BarButton>
      {/* Reversed so a long path keeps its end, where the user is, in view. */}
      <nav className="gbf-path" aria-label="Folder">
        {shown.toReversed().map((step, i) => (
          <span key={step.path} data-drop-folder={step.path}>
            {i === shown.length - 1 ? null : <ChevronRight aria-hidden />}
            <button
              type="button"
              tabIndex={-1}
              aria-current={i === 0 ? 'page' : undefined}
              onClick={() => {
                void goTo(tabId, step.path).catch(reportFailure)
                focusFileList(tabId)
              }}
            >
              {step.name}
            </button>
          </span>
        ))}
      </nav>
      <SearchField tab={tab} query={query} narrow={narrow} />
      {view === 'gallery' && !narrow ? <TileSizeSlider tabId={tabId} /> : null}
      <div className="gbf-switch" role="radiogroup" aria-label="View">
        {VIEWS.map(({ view: name, label, Icon }) => (
          <BarButton
            key={name}
            label={label}
            role="radio"
            aria-checked={view === name}
            onClick={() => {
              runFileCommand(tab, name)
              focusFileList(tabId)
            }}
          >
            <Icon />
          </BarButton>
        ))}
      </div>
      {view === 'gallery' ? null : (
        <BarButton
          label={preview ? 'Hide preview (f)' : 'Show preview (f)'}
          aria-pressed={preview}
          onClick={() => runFileCommand(tab, 'preview')}
        >
          <PanelRight />
        </BarButton>
      )}
      <OptionsMenu tab={tab} state={state} view={view} order={order} />
    </div>
  )
}

function SearchField({
  tab,
  query,
  narrow
}: {
  tab: FileBrowserTab
  query: string
  narrow: boolean
}): React.JSX.Element {
  const { tabId } = tab
  const [focused, setFocused] = useState(false)
  return (
    <label className="gbf-search" data-small={narrow && !focused && query === '' ? '' : undefined}>
      <Search aria-hidden />
      <input
        data-glidebox-file-search={tabId}
        aria-label="Search this folder"
        placeholder="Search this folder"
        spellCheck={false}
        value={query}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onChange={(event) =>
          patchFileBrowser(tabId, { query: event.target.value, cursor: null, marked: [] })
        }
        onKeyDown={(event) => {
          const { key } = event
          if (key === 'Escape') {
            patchFileBrowser(tabId, { query: '' })
            event.currentTarget.blur()
          } else if (key !== 'Enter' && key !== 'ArrowDown' && key !== 'ArrowUp') {
            return
          } else if (event.nativeEvent.isComposing) {
            return
          } else if (key !== 'Enter') {
            // The arrows already move through what was found while the field keeps the keyboard.
            runFileCommand(tab, key === 'ArrowUp' ? 'up' : 'down')
          } else {
            event.currentTarget.blur()
          }
          event.preventDefault()
          event.stopPropagation()
          if (key === 'Escape' || key === 'Enter') {
            focusFileList(tabId)
          }
        }}
      />
      {query ? (
        <button
          type="button"
          tabIndex={-1}
          aria-label="Clear search"
          onClick={() => {
            patchFileBrowser(tabId, { query: '' })
            focusFileList(tabId)
          }}
        >
          <X />
        </button>
      ) : (
        <kbd>/</kbd>
      )}
    </label>
  )
}

function TileSizeSlider({ tabId }: { tabId: string }): React.JSX.Element {
  const size = useGlideboxSetting<number>('files.tileSize')
  return (
    // The handle takes the keyboard when it is dragged; the list gets it back afterwards.
    <div className="gbf-slider" title="Tile size" onPointerUp={() => focusFileList(tabId)}>
      <Image aria-hidden />
      <Slider
        aria-label="Tile size"
        min={90}
        max={640}
        step={10}
        value={[size]}
        // Shown at once and saved on release, so the settings file is not written for every step.
        onValueChange={([value]) =>
          useGlideboxStore.setState(({ config }) => ({
            config: { ...config, options: { ...config.options, 'files.tileSize': value } }
          }))
        }
        onValueCommit={([value]) => saveSetting({ 'files.tileSize': value })}
      />
      <Image aria-hidden />
    </div>
  )
}

function OptionsMenu({
  tab,
  state,
  view,
  order
}: Omit<Props, 'home' | 'narrow'>): React.JSX.Element {
  const { tabId } = tab
  const places = useGlideboxSetting<boolean>('files.places')
  const standard = useGlideboxSetting<string>('files.view')
  const run = (command: Parameters<typeof runFileCommand>[1]) => () => runFileCommand(tab, command)
  return (
    <DropdownMenu
      open={state.dialog === 'options'}
      onOpenChange={(open) => patchFileBrowser(tabId, { dialog: open ? 'options' : null })}
    >
      <DropdownMenuTrigger asChild>
        <BarButton label="Sort and view options (o)">
          <SlidersHorizontal />
        </BarButton>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="min-w-[240px]"
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          focusFileList(tabId, true)
        }}
      >
        <DropdownMenuItem onSelect={run('newFile')}>
          New file <DropdownMenuShortcut>⌃N</DropdownMenuShortcut>
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={run('newFolder')}>
          New folder <DropdownMenuShortcut>⌃⇧N</DropdownMenuShortcut>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuLabel>Sort by</DropdownMenuLabel>
        <DropdownMenuRadioGroup value={order.sort}>
          {SORTS.map(({ sort, label }) => (
            <DropdownMenuRadioItem
              key={sort}
              value={sort}
              onSelect={() => patchFileBrowser(tabId, { sort, reverse: false })}
            >
              {label}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
        <DropdownMenuCheckboxItem checked={order.reverse} onSelect={run('reverse')}>
          Reverse order
        </DropdownMenuCheckboxItem>
        <DropdownMenuSeparator />
        <DropdownMenuCheckboxItem checked={order.hidden} onSelect={run('hidden')}>
          Hidden files
        </DropdownMenuCheckboxItem>
        <DropdownMenuCheckboxItem checked={places} onSelect={run('places')}>
          Places
        </DropdownMenuCheckboxItem>
        <DropdownMenuCheckboxItem
          checked={view === standard}
          disabled={view === standard}
          onSelect={() => saveSetting({ 'files.view': view })}
        >
          Start new ones in this view
        </DropdownMenuCheckboxItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => setTimeout(run('keys'))}>
          Keys <DropdownMenuShortcut>?</DropdownMenuShortcut>
        </DropdownMenuItem>
        <DropdownMenuItem
          onSelect={() => {
            const app = useAppStore.getState()
            app.openSettingsPage()
            app.openSettingsTarget({ pane: 'layout', repoId: null })
          }}
        >
          All settings
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** The folder a place or a step of the path stands for, to mark the one the user is in. */
export const closestFolder = (folder: string, places: readonly string[]): string | undefined =>
  places
    .filter((place) => isInside(folder, place))
    .toSorted((a, b) => b.length - a.length)
    .at(0)
