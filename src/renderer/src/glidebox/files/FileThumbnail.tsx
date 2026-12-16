import { lazy, Suspense, useEffect, useState } from 'react'
import { Play } from 'lucide-react'
import { detectLanguage } from '../../../../shared/editor-language/editor-language-detect'
import {
  kindLabel,
  type FileEntry,
  type FileThumbnail as Thumbnail
} from '../../../../shared/glidebox/file-browser'
import { EntryIcon } from './FileRow'

const CodeTile = lazy(() => import('./CodeTile'))

const MAX_LINES = 22

/** 1:04:09 or 0:32 */
function duration(seconds: number): string {
  const whole = Math.round(seconds)
  const parts = [Math.floor(whole / 3600), Math.floor(whole / 60) % 60, whole % 60]
  const shown = parts[0] > 0 ? parts : parts.slice(1)
  return shown.map((part, i) => (i === 0 ? part : String(part).padStart(2, '0'))).join(':')
}

/** The start of a markdown file as a small page. */
function PageTile({ text }: { text: string }): React.JSX.Element {
  const lines = text
    .replace(/^---\n[\s\S]*?\n---\n/, '')
    .split('\n')
    .filter((line) => line.trim() !== '' && !/^\s*(```|[-|=\s:]+$|<)/.test(line))
    .slice(0, MAX_LINES)
  return (
    <div className="gbf-page">
      {lines.map((line, i) => {
        const level = /^#+ /.exec(line)?.[0].length ?? 0
        const plain = line
          .replace(/^\s*(#+|[-*+]|>|\d+\.) /, '')
          .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
          .replace(/[*_`]/g, '')
        return (
          <p key={i} data-heading={level > 0 ? Math.min(level - 1, 3) : undefined}>
            {plain}
          </p>
        )
      })}
    </div>
  )
}

/** What a file looks like: a picture, the start of its text, or its icon. */
export function FileThumbnail({ entry }: { entry: FileEntry }): React.JSX.Element | null {
  const { path, changed, name } = entry
  const [found, setFound] = useState<{ path: string; thumbnail: Thumbnail | null } | null>(null)
  useEffect(() => {
    let current = true
    void Promise.resolve(window.api.glidebox?.files.thumbnail(path) ?? null)
      .catch(() => null)
      .then((thumbnail) => current && setFound({ path, thumbnail }))
    return () => {
      current = false
    }
  }, [path, changed])
  const thumbnail = found?.path === path ? found.thumbnail : undefined
  if (thumbnail && 'picture' in thumbnail) {
    return (
      <>
        <img src={thumbnail.picture} alt="" draggable={false} />
        {/video$/i.test(kindLabel(entry)) ? <Play aria-hidden className="gbf-play" /> : null}
        {/* Only known for files macOS has indexed. */}
        {thumbnail.seconds ? (
          <span className="gbf-duration">{duration(thumbnail.seconds)}</span>
        ) : null}
      </>
    )
  }
  if (thumbnail && thumbnail.text.trim() !== '') {
    const language = detectLanguage(name)
    return language === 'markdown' ? (
      <PageTile text={thumbnail.text} />
    ) : (
      <Suspense fallback={null}>
        <CodeTile lines={thumbnail.text.split('\n').slice(0, MAX_LINES)} language={language} />
      </Suspense>
    )
  }
  return found ? <EntryIcon entry={entry} /> : null
}
