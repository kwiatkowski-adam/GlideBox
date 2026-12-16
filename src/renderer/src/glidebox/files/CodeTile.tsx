import { useMemo } from 'react'
import { useMonacoColorizedLines } from '@/components/editor/monaco/MonacoCodeExcerpt'

const MAX_LENGTH = 100

/** The start of a code file in the editor's own colours. */
export default function CodeTile({
  lines,
  language
}: {
  lines: readonly string[]
  language: string
}): React.JSX.Element {
  const text = lines.map((line) => line.slice(0, MAX_LENGTH)).join('\n')
  const short = useMemo(() => text.split('\n'), [text])
  const html = useMonacoColorizedLines(short, language)
  return (
    <pre className="gbf-code code-editor-colors">
      {short.map((line, i) =>
        html[i] ? (
          <code key={i} dangerouslySetInnerHTML={{ __html: html[i] }} />
        ) : (
          <code key={i}>{line || ' '}</code>
        )
      )}
    </pre>
  )
}
