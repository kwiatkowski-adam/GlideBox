import { memo, useLayoutEffect, useRef, type CSSProperties } from 'react'
import { ChevronRight, Link } from 'lucide-react'
import { FileTypeIcon, FolderIcon } from '@/components/icons/FileTypeIcon'
import { STATUS_COLORS } from '@/lib/source-control/paths/git-path-decoration'
import {
  changedLabel,
  fileName,
  fileSize,
  itemCount,
  kindLabel,
  type FileEntry
} from '../../../../shared/glidebox/file-browser'
import type { GitFileStatus } from '../../../../shared/git/status/git-status-types'
import { STATUS_LABELS } from '../../../../shared/git/status/git-status-labels'
import { fileIcon, readIconTypes } from '../../../../shared/glidebox/file-icons'
import { useActivePluginIconTheme } from '@/store/plugins/appearance/plugin-icon-themes'
import { useGlideboxSetting } from '../glidebox-store'
import { finishNaming } from './file-operations'

export type EntryMarks = {
  cursor: boolean
  marked: boolean
  /** Cut and waiting to be pasted. */
  cut: boolean
  git: GitFileStatus | null
  /** The tab in which this entry's name is being typed. */
  namingIn: string | null
}

let iconTypes = { setting: '', own: readIconTypes('') }
/** Every row asks, so the setting is only read again when it changed. */
function ownIconTypes(setting: string): typeof iconTypes.own {
  if (iconTypes.setting !== setting) {
    iconTypes = { setting, own: readIconTypes(setting) }
  }
  return iconTypes.own
}

export function EntryIcon({
  entry,
  open = false
}: {
  entry: Pick<FileEntry, 'path' | 'directory'>
  open?: boolean
}): React.JSX.Element {
  const style = useGlideboxSetting<string>('files.icons')
  const types = useGlideboxSetting<string>('files.iconTypes')
  const pluginIcons = useActivePluginIconTheme(({ theme }) => theme !== null)
  if (style !== 'app' && !pluginIcons) {
    const { directory } = entry
    const { glyph, color, family, own } = fileIcon(
      fileName(entry.path),
      { directory, open },
      ownIconTypes(types)
    )
    // The stylesheet picks: the type's own colour from Settings, its family's, then this one.
    const colors: CSSProperties & Record<`--${string}`, string> = {
      '--icon-type': color,
      '--icon-family': directory
        ? 'var(--gb-files-folder-color)'
        : `var(--gb-icon-${family}, var(--gb-files-icon-color))`,
      ...(own?.color ? { '--icon-own': own.color } : {})
    }
    return (
      <span
        aria-hidden
        className={`gbf-icon gbf-glyph${directory ? ' gbf-folder' : ''}`}
        data-vivid={style === 'color' ? '' : undefined}
        style={colors}
      >
        {own?.glyph ?? glyph}
      </span>
    )
  }
  return entry.directory ? (
    <FolderIcon folderPath={entry.path} open={open} className="gbf-icon gbf-folder" />
  ) : (
    <FileTypeIcon filePath={entry.path} className="gbf-icon" />
  )
}

/** What the mouse, dragging and the keyboard need to find an entry on screen. */
export const entryAttributes = (entry: FileEntry, marks: EntryMarks): Record<string, unknown> => ({
  role: 'option',
  'aria-selected': marks.marked || marks.cursor,
  'data-path': entry.path,
  'data-cursor': marks.cursor ? '' : undefined,
  'data-marked': marks.marked ? '' : undefined,
  'data-cut': marks.cut ? '' : undefined,
  'data-drop-folder': entry.directory ? entry.path : undefined,
  draggable: marks.namingIn === null
})

export function EntryName({
  entry,
  marks
}: {
  entry: FileEntry
  marks: EntryMarks
}): React.JSX.Element {
  if (marks.namingIn !== null) {
    return <NameInput tabId={marks.namingIn} name={entry.name} directory={entry.directory} />
  }
  return (
    <>
      <span
        className="gbf-name"
        title={entry.name}
        style={marks.git ? { color: STATUS_COLORS[marks.git] } : undefined}
      >
        {entry.name}
      </span>
      {entry.below ? (
        <span className="gbf-below" title={entry.path}>
          {entry.below}
        </span>
      ) : null}
      {entry.link ? <Link aria-label="Link" className="gbf-link" /> : null}
      {marks.git && !entry.directory ? (
        <span className="gbf-git" style={{ color: STATUS_COLORS[marks.git] }}>
          {STATUS_LABELS[marks.git]}
        </span>
      ) : null}
    </>
  )
}

function NameInput({
  tabId,
  name,
  directory
}: {
  tabId: string
  name: string
  directory: boolean
}): React.JSX.Element {
  const input = useRef<HTMLInputElement>(null)
  const finished = useRef(false)
  useLayoutEffect(() => {
    input.current?.focus()
    const dot = directory ? -1 : name.lastIndexOf('.')
    input.current?.setSelectionRange(0, dot > 0 ? dot : name.length)
  }, [name, directory])
  const finish = (value: string): void => {
    if (!finished.current) {
      finished.current = true
      void finishNaming(tabId, value)
    }
  }
  return (
    <input
      ref={input}
      className="gbf-name-input"
      aria-label={name ? `New name for ${name}` : 'Name'}
      placeholder={directory ? 'Folder name' : 'File name'}
      defaultValue={name}
      spellCheck={false}
      onKeyDown={(event) => {
        event.stopPropagation()
        if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
          finish(event.currentTarget.value)
        } else if (event.key === 'Escape') {
          finish('')
        }
      }}
      onPointerDown={(event) => event.stopPropagation()}
      onBlur={(event) => finish(event.currentTarget.value)}
    />
  )
}

type Columns = { changed: boolean; size: boolean; kind: boolean }

export const FileRow = memo(function FileRow({
  entry,
  columns,
  chevron = false,
  trail = false,
  ...marks
}: EntryMarks & {
  entry: FileEntry
  columns?: Columns
  chevron?: boolean
  /** In Columns: the folder the next column shows. */
  trail?: boolean
}): React.JSX.Element {
  return (
    <div className="gbf-row" data-trail={trail ? '' : undefined} {...entryAttributes(entry, marks)}>
      <EntryIcon entry={entry} open={trail} />
      <EntryName entry={entry} marks={marks} />
      {columns?.kind ? <span className="gbf-cell gbf-kind">{kindLabel(entry)}</span> : null}
      {columns?.changed ? (
        <span className="gbf-cell gbf-changed">
          {entry.changed ? changedLabel(entry.changed) : ''}
        </span>
      ) : null}
      {columns?.size ? (
        <span className="gbf-cell gbf-size">
          {entry.directory ? itemCount(entry.items) : entry.name ? fileSize(entry.size) : ''}
        </span>
      ) : null}
      {chevron && entry.directory ? <ChevronRight aria-hidden className="gbf-chevron" /> : null}
    </div>
  )
})
