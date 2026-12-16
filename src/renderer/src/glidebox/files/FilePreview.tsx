import { lazy, Suspense, useEffect, useState } from 'react'
import { ImageViewer, MarkdownPreview, MediaViewer } from '@/components/editor/editor-lazy-views'
import { CLIENT_LOCAL_FILE_TARGET } from '@/components/terminal-pane/host-files/terminal-host-workspace-file'
import { userNamedFileAccess } from '@/lib/files/access/local-file-access'
import { readRuntimeFileContent } from '@/runtime/files/reads/runtime-file-read-client'
import type { RuntimeReadableFileContent } from '@/runtime/files/runtime-file-client-types'
import { detectLanguage } from '../../../../shared/editor-language/editor-language-detect'
import { QuickLookPicture } from './QuickLookPicture'

const CodeExcerpt = lazy(() => import('@/components/editor/monaco/MonacoCodeExcerpt'))

// Long enough that holding an arrow key reads nothing, short enough to feel immediate.
const SETTLE_MS = 90
const MAX_LINES = 1500
const MAX_LINE_LENGTH = 2000

type Loaded = { path: string; content?: RuntimeReadableFileContent; error?: string }

/** The highlighted file, drawn by the same viewers its tab would use. */
export function FilePreview({
  path,
  changed
}: {
  path: string
  /** When the file was last written; a new value reads it again. */
  changed: number
}): React.JSX.Element {
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  useEffect(() => {
    let current = true
    const timer = setTimeout(() => {
      readRuntimeFileContent({
        target: CLIENT_LOCAL_FILE_TARGET,
        filePath: path,
        access: userNamedFileAccess(),
        pageOversizedBinary: true
      })
        .then((content): Loaded => ({ path, content }))
        .catch((error): Loaded => ({
          path,
          error: error instanceof Error ? error.message : String(error)
        }))
        .then((next) => current && setLoaded(next))
    }, SETTLE_MS)
    return () => {
      current = false
      clearTimeout(timer)
    }
  }, [path, changed])
  // The last file stays up until the next one is read, so arrowing through a folder never flashes.
  return (
    <div className="h-full min-h-0 overflow-hidden" data-glidebox-file-preview={loaded?.path}>
      {loaded ? (
        <Suspense fallback={null}>
          <Contents key={loaded.path} {...loaded} />
        </Suspense>
      ) : null}
    </div>
  )
}

function Contents({ path, content, error }: Loaded): React.JSX.Element {
  const picture = (
    <div className="flex h-full items-center justify-center p-4">
      <QuickLookPicture
        path={path}
        fallback={<Note>{error ?? 'No preview for this file type.'}</Note>}
      />
    </div>
  )
  if (!content) {
    return picture
  }
  const { mimeType = '', mediaUrl, size } = content
  if (mediaUrl && /^(video|audio)\//.test(mimeType)) {
    return (
      <MediaViewer src={mediaUrl} mimeType={mimeType} filePath={path} playbackCacheKey={path} />
    )
  }
  if (content.isImage || mimeType === 'application/pdf') {
    return (
      <ImageViewer
        content={content.content}
        src={mediaUrl}
        byteSize={size}
        filePath={path}
        mimeType={mimeType}
      />
    )
  }
  if (content.isBinary) {
    return picture
  }
  if (content.content === '') {
    return <Note>Empty file.</Note>
  }
  const language = detectLanguage(path)
  if (language === 'markdown') {
    return (
      <MarkdownPreview content={content.content} filePath={path} scrollCacheKey={`files:${path}`} />
    )
  }
  const all = content.content.split('\n')
  return (
    <div className="scrollbar-editor h-full overflow-auto">
      <CodeExcerpt
        lines={all.slice(0, MAX_LINES).map((line) => line.slice(0, MAX_LINE_LENGTH))}
        firstLineNumber={1}
        highlightedStartLine={0}
        highlightedEndLine={0}
        language={language}
      />
      {all.length > MAX_LINES ? (
        <Note>{`First ${MAX_LINES} of ${all.length} lines. Press Enter to open the whole file.`}</Note>
      ) : null}
    </div>
  )
}

export const Note = ({ children }: { children: React.ReactNode }): React.JSX.Element => (
  <p className="p-4 text-center text-sm text-muted-foreground">{children}</p>
)
