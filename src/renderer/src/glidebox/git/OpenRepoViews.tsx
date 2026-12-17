import { useState } from 'react'
import {
  Archive,
  ChevronDown,
  ChevronRight,
  FileDiff as FileDiffIcon,
  Folders,
  GitBranch,
  GitCommitHorizontal,
  GitPullRequest,
  ShieldAlert,
  Tag,
  Workflow
} from 'lucide-react'
import { DragLine } from '../files/DragLine'
import { focusFileList } from '../files/file-list-focus'
import { discard, newBranch } from './git-commands'
import { openGraph, openPage, workspaceOf } from './git-openers'
import { patchGitTab, type RepoSection } from './git-state'
import { CommitDiff, FileDiff } from './DiffView'
import { chosenSide, fileSides, type FileSide, type OpenRepoProps } from './open-repo'
import {
  BranchRows,
  CommitBox,
  CommitRows,
  FileRows,
  LineCounts,
  PrRows,
  StashRows,
  TagRows,
  toggleStaged,
  WorktreeRows
} from './RepoParts'

const SECTIONS: readonly { id: RepoSection; label: string; Icon: typeof Tag }[] = [
  { id: 'changes', label: 'Changes', Icon: FileDiffIcon },
  { id: 'commits', label: 'Commits', Icon: GitCommitHorizontal },
  { id: 'branches', label: 'Branches', Icon: GitBranch },
  { id: 'prs', label: 'Pull requests', Icon: GitPullRequest },
  { id: 'stashes', label: 'Stash', Icon: Archive },
  { id: 'tags', label: 'Tags', Icon: Tag },
  { id: 'worktrees', label: 'Worktrees', Icon: Folders }
]

const EMPTY: Record<RepoSection, string> = {
  changes: 'Everything is committed.',
  commits: 'No commits yet.',
  branches: 'No branches yet.',
  prs: 'No open pull requests.',
  stashes: 'Nothing put aside.',
  tags: 'No tags.',
  worktrees: 'No worktrees.'
}

const sizeOf = ({ details, hub }: OpenRepoProps): Record<RepoSection, number> => ({
  changes: details.files.length,
  commits: details.commits.length,
  branches: details.branches.length,
  prs: hub?.prs.length ?? 0,
  stashes: details.stashes.length,
  tags: details.tags.length,
  worktrees: details.worktrees.length
})

function SectionRows({
  id,
  ...props
}: OpenRepoProps & { id: RepoSection }): React.JSX.Element | null {
  switch (id) {
    case 'commits':
      return <CommitRows {...props} commits={props.details.commits} />
    case 'branches':
      return <BranchRows {...props} />
    case 'prs':
      return <PrRows {...props} />
    case 'stashes':
      return <StashRows {...props} />
    case 'tags':
      return <TagRows {...props} />
    case 'worktrees':
      return <WorktreeRows {...props} />
    case 'changes':
      return null
  }
}

const commitOf = (cursor: string | null): string | null =>
  cursor?.startsWith('c:') ? cursor.slice(2) : null

// ---- Table: sections, rows, details

export function OpenRepoTable(props: OpenRepoProps & { section: RepoSection }): React.JSX.Element {
  const { tab, repo, details, hub, cursor, narrow, section } = props
  const sizes = sizeOf(props)
  const { staged, open } = fileSides(details.files)
  const side = chosenSide(details, cursor)
  const oid = commitOf(cursor) ?? details.commits[0]?.oid
  const go = (id: RepoSection): void => {
    patchGitTab(tab.tabId, { section: id, cursor: null })
    focusFileList(tab.tabId)
  }
  const detail =
    section === 'changes' && side ? (
      <section className="gbg-detail">
        <header title={side.file.path}>
          <b>{side.file.path.split('/').at(-1)}</b>
          <LineCounts file={side.file} />
        </header>
        <FileDiff repo={repo} side={side} version={details} />
      </section>
    ) : section === 'commits' && oid ? (
      <section className="gbg-detail">
        <header>
          <b>{details.commits.find((one) => one.oid === oid)?.title}</b>
        </header>
        <CommitDiff repo={repo} oid={oid} />
      </section>
    ) : null
  return (
    <div className="gbf-body" data-below={narrow ? '' : undefined}>
      <nav className="gbg-sections scrollbar-sleek" aria-label="Parts of the repo">
        {SECTIONS.map(({ id, label, Icon }) =>
          sizes[id] === 0 && (id === 'tags' || id === 'stashes') ? null : (
            <button
              key={id}
              type="button"
              tabIndex={-1}
              aria-current={id === section ? 'page' : undefined}
              onClick={() => go(id)}
            >
              <Icon aria-hidden />
              <span>{label}</span>
              {id === 'commits' ? null : <small>{sizes[id] || ''}</small>}
            </button>
          )
        )}
        {narrow || !(hub || workspaceOf(repo)) ? null : (
          <>
            <hr />
            {workspaceOf(repo) ? (
              <button type="button" tabIndex={-1} onClick={() => openGraph(tab, repo)}>
                <Workflow aria-hidden />
                <span>Commit graph</span>
              </button>
            ) : null}
            {hub ? (
              <button
                type="button"
                tabIndex={-1}
                onClick={() => openPage(tab, `${hub.url}/security/dependabot`)}
              >
                <ShieldAlert aria-hidden />
                <span>Alerts</span>
                <small>{hub.alerts || ''}</small>
              </button>
            ) : null}
          </>
        )}
      </nav>
      <div className="gbg-files" data-wide={detail ? undefined : ''}>
        <div className="gbf-scroll gbg-list scrollbar-sleek">
          {sizes[section] === 0 ? <p className="gbf-note">{EMPTY[section]}</p> : null}
          {section === 'changes' ? (
            <>
              <FileGroup {...props} title="Staged" sides={staged} chosen={side?.key} />
              <FileGroup {...props} title="Not staged" sides={open} chosen={side?.key} />
            </>
          ) : (
            <SectionRows
              {...props}
              id={section}
              cursor={section === 'commits' && oid ? `c:${oid}` : cursor}
            />
          )}
        </div>
        {section === 'changes' && details.files.length > 0 ? <CommitBox {...props} /> : null}
      </div>
      {detail ? (
        <>
          {narrow ? null : (
            <DragLine
              option="git.filesSize"
              label="Resize the file list"
              measure={(at, line) => {
                const body = line.parentElement?.getBoundingClientRect()
                const left = line.previousElementSibling?.getBoundingClientRect().left ?? 0
                return body ? (100 * (at.clientX - left)) / body.width : 0
              }}
            />
          )}
          {detail}
        </>
      ) : null}
    </div>
  )
}

function FileGroup({
  title,
  sides,
  chosen,
  ...props
}: OpenRepoProps & {
  title: string
  sides: FileSide[]
  chosen: string | undefined
}): React.JSX.Element | null {
  const staged = sides[0]?.staged ?? false
  return sides.length === 0 ? null : (
    <section aria-label={title}>
      <h4>
        {title}
        <button type="button" tabIndex={-1} onClick={() => toggleStaged(props.repo, sides, staged)}>
          {staged ? 'Unstage all' : 'Stage all'}
        </button>
      </h4>
      <FileRows {...props} sides={sides} chosen={chosen} />
    </section>
  )
}

// ---- Inbox: everything open on one page

function Fold({
  title,
  size,
  tools,
  closed,
  children
}: {
  title: string
  size?: number
  tools?: React.ReactNode
  closed?: boolean
  children: React.ReactNode
}): React.JSX.Element {
  const [open, setOpen] = useState(!closed)
  const Arrow = open ? ChevronDown : ChevronRight
  return (
    <section className="gbg-fold" aria-label={title}>
      <header>
        <button type="button" tabIndex={-1} aria-expanded={open} onClick={() => setOpen(!open)}>
          <Arrow aria-hidden />
          <b>{title}</b>
          {size === undefined ? null : <small>{size}</small>}
        </button>
        {open ? tools : null}
      </header>
      {open ? children : null}
    </section>
  )
}

const Ghost = (props: React.ComponentProps<'button'>): React.JSX.Element => (
  <button type="button" tabIndex={-1} className="gbg-ghost" {...props} />
)

export function OpenRepoInbox(props: OpenRepoProps): React.JSX.Element {
  const { tab, repo, details, cursor, narrow, hub } = props
  const { staged, open } = fileSides(details.files)
  const sizes = sizeOf(props)
  const side = commitOf(cursor) ? undefined : chosenSide(details, cursor)
  const oid = commitOf(cursor)
  const local = details.commits.filter((one) => one.local)
  const pushed = details.commits.filter((one) => !one.local)
  const below = side ? (
    <div className="gbg-inline">
      <FileDiff repo={repo} side={side} version={details} />
    </div>
  ) : null
  const commits = (list: typeof local): React.JSX.Element => (
    <>
      <CommitRows {...props} commits={list} />
      {oid && list.some((one) => one.oid === oid) ? (
        <div className="gbg-inline">
          <CommitDiff repo={repo} oid={oid} />
        </div>
      ) : null}
    </>
  )
  return (
    <div className="gbf-body gbg-flow scrollbar-sleek" data-below={narrow ? '' : undefined}>
      <div className="gbf-scroll scrollbar-sleek">
        <Fold
          title="Not committed"
          size={sizes.changes}
          tools={
            open.length > 0 ? (
              <>
                <Ghost
                  onClick={() =>
                    void discard(
                      tab,
                      repo,
                      open.map(({ file }) => file.path)
                    )
                  }
                >
                  Discard all
                </Ghost>
                <Ghost onClick={() => toggleStaged(repo, open, false)}>Stage all</Ghost>
              </>
            ) : null
          }
        >
          {sizes.changes === 0 ? <p className="gbf-note">{EMPTY.changes}</p> : null}
          <FileRows {...props} sides={[...staged, ...open]} chosen={side?.key} below={below} />
          {sizes.changes > 0 ? <CommitBox {...props} /> : null}
        </Fold>
      </div>
      <div className="gbf-scroll gbg-aside scrollbar-sleek">
        {local.length > 0 ? (
          <Fold title="Not pushed" size={local.length}>
            {commits(local)}
          </Fold>
        ) : null}
        {pushed.length > 0 ? (
          <Fold
            title="On GitHub"
            tools={
              workspaceOf(repo) ? <Ghost onClick={() => openGraph(tab, repo)}>Graph</Ghost> : null
            }
          >
            {commits(pushed)}
          </Fold>
        ) : null}
        {sizes.prs > 0 ? (
          <Fold title="Pull requests" size={sizes.prs}>
            <PrRows {...props} />
          </Fold>
        ) : null}
        <Fold
          title="Branches"
          size={sizes.branches}
          tools={<Ghost onClick={() => void newBranch(tab, repo)}>New</Ghost>}
        >
          <BranchRows {...props} />
        </Fold>
        {(['stashes', 'tags'] as const).map((id) =>
          sizes[id] > 0 ? (
            <Fold
              key={id}
              title={SECTIONS.find((one) => one.id === id)?.label ?? ''}
              size={sizes[id]}
              closed
            >
              <SectionRows {...props} id={id} />
            </Fold>
          ) : null
        )}
        {hub && hub.alerts > 0 ? (
          <Ghost onClick={() => openPage(tab, `${hub.url}/security/dependabot`)}>
            {hub.alerts} security {hub.alerts === 1 ? 'alert' : 'alerts'}
          </Ghost>
        ) : null}
      </div>
    </div>
  )
}
