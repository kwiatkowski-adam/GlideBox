import type { ComponentProps } from 'react'
import { BinaryFileDefaultAppButton } from '@/components/editor/document-media/BinaryFileDefaultAppButton'
import { useTranslate } from '@/i18n/use-translate'
import { QuickLookPicture } from './QuickLookPicture'

/** A file no viewer can show: macOS's picture of it when there is one, and a way out to its own app. */
export function BinaryFileView({
  path,
  source
}: {
  path: string
  source?: ComponentProps<typeof BinaryFileDefaultAppButton>['source']
}): React.JSX.Element {
  const t = useTranslate()
  const cannotDisplay = t(
    'auto.components.editor.EditorContent.b9de81ba52',
    'Binary file — cannot display'
  )
  // macOS can only look at files on this computer.
  const isLocal = source?.target.kind === 'local' && !source.connectionId
  return (
    <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 p-4 text-sm text-muted-foreground">
      {isLocal ? <QuickLookPicture path={path} fallback={cannotDisplay} /> : cannotDisplay}
      {source && <BinaryFileDefaultAppButton source={source} />}
    </div>
  )
}
