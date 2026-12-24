import { useMemo } from 'react'
import { diffLines } from 'diff'

const MAX_LINES = 2000
const NEARBY = 3

type Line = { kind: 'same' | 'new' | 'old'; text: string }

/** Two versions of a text, with what stayed the same folded away. */
export function TextDiff({ before, after }: { before: string; after: string }): React.JSX.Element {
  const lines = useMemo(() => linesOf(before, after), [before, after])
  const near = new Set(
    lines.flatMap(({ kind }, i) =>
      kind === 'same' ? [] : Array.from({ length: 2 * NEARBY + 1 }, (_, n) => i + n - NEARBY)
    )
  )
  if (near.size === 0) {
    return <p className="gbf-note">The text is the same.</p>
  }
  const rows: React.JSX.Element[] = []
  let hidden = 0
  const fold = (i: number): void => {
    if (hidden > 0) {
      rows.push(
        <p key={`fold ${i}`} className="gbb-fold">
          {hidden === 1 ? '1 line' : `${hidden} lines`} the same
        </p>
      )
      hidden = 0
    }
  }
  lines.slice(0, MAX_LINES).forEach(({ kind, text }, i) => {
    if (!near.has(i)) {
      hidden += 1
      return
    }
    fold(i)
    rows.push(
      <div key={i} className="gbb-line" data-kind={kind}>
        <i aria-label={kind === 'new' ? 'Added' : kind === 'old' ? 'Removed' : undefined}>
          {kind === 'new' ? '+' : kind === 'old' ? '−' : ''}
        </i>
        <span dir="auto">{text || ' '}</span>
      </div>
    )
  })
  fold(lines.length)
  return (
    <div className="gbb-diff">
      {rows}
      {lines.length > MAX_LINES ? (
        <p className="gbb-fold">The rest is too long to show here.</p>
      ) : null}
    </div>
  )
}

function linesOf(before: string, after: string): Line[] {
  return diffLines(before, after).flatMap(({ value, added, removed }): Line[] =>
    value
      .replace(/\n$/, '')
      .split('\n')
      .map((text) => ({ kind: added ? 'new' : removed ? 'old' : 'same', text }))
  )
}
