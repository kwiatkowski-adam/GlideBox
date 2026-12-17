import { useState } from 'react'
import { Check } from 'lucide-react'
import { changedLines, lineKey, patchOf } from '../../../../shared/glidebox/git-parse'
import type { DiffFile, DiffRequest } from '../../../../shared/glidebox/git-tab'
import { act, discardLines } from './git-commands'
import { useDiff, type FileSide } from './open-repo'

// ponytail: a longer diff is cut here; drawing only the lines on screen would lift this.
const MAX_LINES = 3000

/** The change in one file, where blocks and single lines can be staged, unstaged and discarded. */
export function FileDiff({
  repo,
  side,
  version
}: {
  repo: string
  side: FileSide
  version: unknown
}): React.JSX.Element {
  const { file, staged } = side
  const { path, untracked } = file
  const loaded = useDiff(repo, { of: 'file', path, staged, untracked }, version)
  if (!loaded) {
    return <div className="gbg-diff" aria-busy />
  }
  const [diff] = loaded.files
  if (loaded.error || !diff || diff.binary || diff.hunks.length === 0) {
    return (
      <p className="gbf-note">
        {loaded.error ??
          (diff?.binary
            ? 'Not a text file, so its change cannot be shown as lines.'
            : file.from
              ? `Renamed from ${file.from}.`
              : 'No lines changed.')}
      </p>
    )
  }
  // Lines picked in an older version of the file mean nothing in this one.
  return <StagingDiff key={JSON.stringify(diff)} repo={repo} side={side} diff={diff} />
}

function StagingDiff({
  repo,
  side: { file, staged },
  diff
}: {
  repo: string
  side: FileSide
  diff: DiffFile
}): React.JSX.Element {
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set())
  const { path, untracked, unstaged } = file
  // A file in conflict has no single change to take lines from.
  const fixed = !staged && unstaged === 'U'
  const stage = (keys: ReadonlySet<string>): void => {
    const patch = patchOf(diff, keys, staged)
    if (patch) {
      void act(repo, { do: staged ? 'unstageLines' : 'stageLines', path, patch })
    }
  }
  const discard = (keys: ReadonlySet<string>): void => {
    const patch = patchOf(diff, keys, true)
    if (patch) {
      void discardLines(repo, path, patch)
    }
  }
  const verb = staged ? 'Unstage' : 'Stage'
  const buttons = (keys: ReadonlySet<string>, what: string): React.JSX.Element | null =>
    fixed ? null : (
      <>
        {staged || untracked ? null : (
          <button type="button" tabIndex={-1} onClick={() => discard(keys)}>
            Discard {what}
          </button>
        )}
        <button type="button" tabIndex={-1} data-main onClick={() => stage(keys)}>
          {verb} {what}
        </button>
      </>
    )
  return (
    <DiffLines
      diff={diff}
      picked={fixed ? undefined : picked}
      pick={(key) => {
        const next = new Set(picked)
        if (!next.delete(key)) {
          next.add(key)
        }
        setPicked(next)
      }}
      tools={(hunk) => {
        const own = changedLines(diff, hunk).filter((key) => picked.has(key))
        return own.length > 0
          ? buttons(new Set(own), own.length === 1 ? '1 line' : `${own.length} lines`)
          : buttons(new Set(changedLines(diff, hunk)), 'block')
      }}
    />
  )
}

function DiffLines({
  diff,
  picked,
  pick,
  tools
}: {
  diff: DiffFile
  picked?: ReadonlySet<string>
  pick?: (key: string) => void
  tools?: (hunk: number) => React.ReactNode
}): React.JSX.Element {
  let room = MAX_LINES
  return (
    <div className="gbg-diff scrollbar-sleek">
      {diff.hunks.map((hunk, h) => {
        const lines = hunk.lines.slice(0, Math.max(0, room))
        room -= hunk.lines.length
        // A deleted file has only old lines.
        const numbers = hunk.lines.flatMap(({ now }) => now ?? [])
        const own = numbers.length > 0 ? numbers : hunk.lines.flatMap(({ old }) => old ?? [])
        const [first, last] = [own[0], own.at(-1)]
        return lines.length === 0 ? null : (
          <section key={`${hunk.oldStart}:${hunk.newStart}`}>
            <header>
              <span>{first === last ? `Line ${first}` : `Lines ${first} to ${last}`}</span>
              {tools?.(h)}
            </header>
            {lines.map(({ kind, text, old, now }, i) => {
              const key = lineKey(h, i)
              const pickable = pick && kind !== 'same'
              const on = picked?.has(key) ?? false
              return (
                <div key={key} className="gbg-line" data-kind={kind}>
                  {picked ? (
                    pickable ? (
                      <button
                        type="button"
                        role="checkbox"
                        tabIndex={-1}
                        aria-checked={on}
                        aria-label={`Pick line ${now ?? old}`}
                        className="gbg-box"
                        onClick={() => pick(key)}
                      >
                        {on ? <Check /> : null}
                      </button>
                    ) : (
                      <span className="gbg-box" data-empty />
                    )
                  ) : null}
                  <i>{now ?? old}</i>
                  <code>{text || ' '}</code>
                </div>
              )
            })}
          </section>
        )
      })}
      {room < 0 ? <p className="gbf-note">The rest is too long to show here.</p> : null}
    </div>
  )
}

/** Everything one commit changed. */
export function CommitDiff({ repo, oid }: { repo: string; oid: string }): React.JSX.Element {
  const request: DiffRequest = { of: 'commit', oid }
  const loaded = useDiff(repo, request, null)
  if (!loaded) {
    return <div className="gbg-diff" aria-busy />
  }
  if (loaded.error || loaded.files.length === 0) {
    return <p className="gbf-note">{loaded.error ?? 'This commit changes no files by itself.'}</p>
  }
  return (
    <div className="gbf-scroll scrollbar-sleek">
      {loaded.files.slice(0, 100).map((file) => (
        <section key={file.header[0]} className="gbg-commit-file">
          <h4>{file.path}</h4>
          {file.hunks.length > 0 ? (
            <DiffLines diff={file} />
          ) : (
            <p className="gbf-note">{file.binary ? 'Not a text file.' : 'No lines changed.'}</p>
          )}
        </section>
      ))}
      {loaded.files.length > 100 ? (
        <p className="gbf-note">And {loaded.files.length - 100} more files.</p>
      ) : null}
    </div>
  )
}
