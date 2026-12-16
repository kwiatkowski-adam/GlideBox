import { Download, Folder, HardDrive, House, Image, Film, Monitor, Pin } from 'lucide-react'
import { fileName, readPins, type FilePlace } from '../../../../shared/glidebox/file-browser'
import { useGlideboxSetting } from '../glidebox-store'
import { DragLine } from './DragLine'
import { closestFolder } from './FileToolbar'
import { useWorkspaceRoot } from './use-entry-marks'

const ICONS: Record<string, typeof Folder> = {
  Desktop: Monitor,
  Downloads: Download,
  Pictures: Image,
  Movies: Film
}

/** Home, pinned folders and disks. Clicks and drops are handled by the browser around it. */
export function FilePlaces({
  worktreeId,
  folder,
  places
}: {
  worktreeId: string
  folder: string
  places: readonly FilePlace[]
}): React.JSX.Element {
  const pins = readPins(useGlideboxSetting<string>('files.pinned'))
  const workspace = useWorkspaceRoot(worktreeId)
  const pinned = [...new Set([...(workspace ? [workspace] : []), ...pins])]
  const groups = [
    {
      title: 'Places',
      items: places
        .filter(({ kind }) => kind !== 'disk')
        .map(({ name, path, kind }) => ({
          name,
          path,
          Icon: kind === 'home' ? House : (ICONS[name] ?? Folder)
        }))
    },
    {
      title: 'Pinned',
      items: pinned.map((path) => ({
        name: fileName(path),
        path,
        Icon: path === workspace ? Folder : Pin
      }))
    },
    {
      title: 'Disks',
      items: places
        .filter(({ kind }) => kind === 'disk')
        .map(({ name, path }) => ({ name, path, Icon: HardDrive }))
    }
  ]
  const here = closestFolder(
    folder,
    groups.flatMap(({ items }) => items.map(({ path }) => path))
  )
  return (
    <aside className="gbf-places" aria-label="Places">
      <div className="gbf-scroll scrollbar-sleek">
        {groups
          .filter(({ items }) => items.length > 0)
          .map(({ title, items }) => (
            <section key={title}>
              <h4>{title}</h4>
              {items.map(({ name, path, Icon }) => (
                <button
                  key={path}
                  type="button"
                  tabIndex={-1}
                  title={path}
                  data-elsewhere
                  data-path={path}
                  data-drop-folder={path}
                  data-here={path === here ? '' : undefined}
                  data-pinned={title === 'Pinned' && path !== workspace ? '' : undefined}
                >
                  <Icon aria-hidden className="gbf-icon" />
                  <span className="gbf-name">{name}</span>
                </button>
              ))}
            </section>
          ))}
      </div>
      <DragLine
        option="files.placesWidth"
        label="Resize places"
        measure={(at, line) => at.clientX - (line.parentElement?.getBoundingClientRect().left ?? 0)}
      />
    </aside>
  )
}
