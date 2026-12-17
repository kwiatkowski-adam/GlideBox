import { useState } from 'react'
import { act } from './git-commands'
import { openPage } from './git-openers'
import { patchGitTab, useGitTabs } from './git-state'
import { CommitDiff, FileDiff } from './DiffView'
import { chosenSide, fileSides, type FileSide, type OpenRepoProps } from './open-repo'
import { CommitBox, LineCounts, toggleStaged } from './RepoParts'

// ---- Tracks: a file moves from lane to lane until it is on GitHub

const DRAG = 'application/x-glidebox-git'

function Lane({
  title,
  size,
  takes,
  onTake,
  foot,
  children
}: {
  title: string
  size?: number
  /** Which lane's cards can be dropped here. */
  takes?: string
  onTake?: (key: string) => void
  foot?: React.ReactNode
  children: React.ReactNode
}): React.JSX.Element {
  const [over, setOver] = useState(false)
  const fits = (event: React.DragEvent): boolean =>
    takes !== undefined && event.dataTransfer.types.includes(`${DRAG}-${takes}`)
  return (
    <section
      className="gbg-lane"
      aria-label={title}
      data-over={over ? '' : undefined}
      onDragOver={(event) => {
        if (fits(event)) {
          event.preventDefault()
          event.stopPropagation()
          setOver(true)
        }
      }}
      onDragLeave={(event) => {
        const { relatedTarget } = event
        if (!(relatedTarget instanceof Node && event.currentTarget.contains(relatedTarget))) {
          setOver(false)
        }
      }}
      onDrop={(event) => {
        if (fits(event)) {
          event.preventDefault()
          event.stopPropagation()
          setOver(false)
          onTake?.(event.dataTransfer.getData(`${DRAG}-${takes}`))
        }
      }}
    >
      <h3>
        {title}
        {size === undefined ? null : <small>{size}</small>}
      </h3>
      <div className="gbf-scroll scrollbar-sleek">{children}</div>
      {foot ? <footer>{foot}</footer> : null}
    </section>
  )
}

function Card({
  tab,
  id,
  lane,
  title,
  below,
  right,
  chosen
}: {
  tab: OpenRepoProps['tab']
  id: string
  lane: string
  title: string
  below: string
  right?: React.ReactNode
  chosen: boolean
}): React.JSX.Element {
  return (
    <div
      className="gbg-card"
      role="option"
      aria-selected={chosen}
      data-row={id}
      title={title}
      draggable
      onDragStart={(event) => {
        event.stopPropagation()
        event.dataTransfer.effectAllowed = 'move'
        event.dataTransfer.setData(`${DRAG}-${lane}`, id)
      }}
      onClick={() =>
        patchGitTab(tab.tabId, {
          cursor: useGitTabs.getState()[tab.tabId]?.cursor === id ? null : id
        })
      }
    >
      <div>
        <b>{title}</b>
        {right}
      </div>
      <small>{below}</small>
    </div>
  )
}

export function OpenRepoTracks(props: OpenRepoProps): React.JSX.Element {
  const { tab, repo, details, summary, hub, cursor, narrow } = props
  const { staged, open } = fileSides(details.files)
  const local = details.commits.filter((one) => one.local)
  const pushed = details.commits.filter((one) => !one.local)
  const oid = cursor?.startsWith('c:') ? cursor.slice(2) : null
  // Only once a card is picked: the lanes are about where things are, not what is in them.
  const side = cursor && !oid ? chosenSide(details, cursor) : undefined
  const fileCards = (sides: FileSide[]): React.JSX.Element[] =>
    sides.slice(0, 200).map((one) => {
      const parts = one.file.path.split('/')
      return (
        <Card
          key={one.key}
          tab={tab}
          id={one.key}
          lane={one.staged ? 'staged' : 'changed'}
          title={parts.at(-1) ?? ''}
          below={parts.slice(0, -1).join('/') || 'top folder'}
          right={<LineCounts file={one.file} />}
          chosen={one.key === side?.key}
        />
      )
    })
  const commitCards = (list: typeof local, lane: string): React.JSX.Element[] =>
    list.map((one) => (
      <Card
        key={one.oid}
        tab={tab}
        id={`c:${one.oid}`}
        lane={lane}
        title={one.title}
        below={one.author}
        chosen={one.oid === oid}
      />
    ))
  const move = (from: FileSide[], isStaged: boolean) => (key: string) =>
    toggleStaged(
      repo,
      from.filter((one) => one.key === key),
      isStaged
    )
  const push = (): void => void act(repo, { do: 'push' })
  const branch = details.branch
  const canAsk =
    hub &&
    branch &&
    branch !== hub.branch &&
    details.upstream &&
    !hub.prs.some((pr) => pr.branch === branch)
  return (
    <div className="gbg-tracks-open">
      <div className="gbg-lanes" data-small={narrow ? '' : undefined}>
        <Lane
          title="Changed"
          size={open.length}
          takes="staged"
          onTake={move(staged, true)}
          foot={
            open.length > 0 ? (
              <button
                type="button"
                className="gbg-do"
                onClick={() => toggleStaged(repo, open, false)}
              >
                Stage all
              </button>
            ) : null
          }
        >
          {open.length === 0 ? (
            <p className="gbf-note">Everything is committed.</p>
          ) : (
            fileCards(open)
          )}
        </Lane>
        <Lane
          title="Ready to commit"
          size={staged.length}
          takes="changed"
          onTake={move(open, false)}
          foot={details.files.length > 0 ? <CommitBox {...props} /> : null}
        >
          {staged.length === 0 ? (
            <p className="gbg-drop">{open.length > 0 ? 'Drop files here' : 'Nothing staged'}</p>
          ) : (
            fileCards(staged)
          )}
        </Lane>
        <Lane
          title="Committed"
          size={summary?.unpushed ?? local.length}
          takes="staged"
          onTake={() =>
            document
              .querySelector<HTMLElement>(`[data-glidebox-git="${tab.tabId}"] .gbg-commit textarea`)
              ?.focus()
          }
          foot={
            local.length > 0 && summary?.remote ? (
              <button type="button" className="gbg-do" data-main onClick={push}>
                Push {summary.unpushed}
              </button>
            ) : null
          }
        >
          {commitCards(local, 'committed')}
        </Lane>
        <Lane
          title="On GitHub"
          takes="committed"
          onTake={push}
          foot={
            canAsk ? (
              <button
                type="button"
                className="gbg-do"
                onClick={() =>
                  openPage(tab, `${hub.url}/compare/${encodeURIComponent(branch)}?expand=1`)
                }
              >
                Open pull request
              </button>
            ) : null
          }
        >
          {commitCards(pushed, 'pushed')}
        </Lane>
      </div>
      {side || oid ? (
        <section className="gbg-detail gbg-under">
          {side ? (
            <FileDiff repo={repo} side={side} version={details} />
          ) : oid ? (
            <CommitDiff repo={repo} oid={oid} />
          ) : null}
        </section>
      ) : null}
    </div>
  )
}
