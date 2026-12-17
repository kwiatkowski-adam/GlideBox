import { useEffect, useState } from 'react'
import { extractIpcErrorMessage } from '@/runtime/errors/ipc-error'
import type {
  DiffFile,
  DiffRequest,
  GitCommit,
  HubRepo,
  RepoDetails,
  RepoSummary
} from '../../../../shared/glidebox/git-tab'
import type { GitTab } from './git-openers'

export type DetailFile = RepoDetails['files'][number]
/** A file in one of its two roles: the part that will be committed, and the part that will not yet. */
export type FileSide = { key: string; file: DetailFile; staged: boolean }

export type OpenRepoProps = {
  tab: GitTab
  repo: string
  details: RepoDetails
  summary: RepoSummary | undefined
  hub: HubRepo | null
  cursor: string | null
  narrow: boolean
}

export const fileSides = (
  files: readonly DetailFile[]
): { staged: FileSide[]; open: FileSide[] } => ({
  staged: files
    .filter(({ staged }) => staged)
    .map((file) => ({ key: `s:${file.path}`, file, staged: true })),
  open: files
    .filter(({ unstaged }) => unstaged)
    .map((file) => ({ key: `u:${file.path}`, file, staged: false }))
})

export const commitKey = ({ oid }: GitCommit): string => `c:${oid}`

/** The highlighted file. After it was staged the highlight stays with the file, then falls to the first one. */
export function chosenSide(details: RepoDetails, cursor: string | null): FileSide | undefined {
  const { staged, open } = fileSides(details.files)
  const all = [...open, ...staged]
  return (
    all.find(({ key }) => key === cursor) ??
    all.find(({ file }) => file.path === cursor?.slice(2)) ??
    all[0]
  )
}

/** Both names of a renamed file, or git would only see half of the change. */
export const pathsOf = (sides: readonly FileSide[]): string[] =>
  sides.flatMap(({ file, staged }) => (staged && file.from ? [file.path, file.from] : [file.path]))

type Loaded = { key: string; files: DiffFile[]; error: string | null }

/** A diff, read again whenever the repo changes. The old one stays until the new one is there. */
export function useDiff(
  repo: string,
  request: DiffRequest | null,
  version: unknown
): Loaded | null {
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const key = request ? JSON.stringify([repo, request]) : null
  // A commit never changes.
  const when = request?.of === 'commit' ? null : version
  useEffect(() => {
    if (!key) {
      return
    }
    let current = true
    const [path, wanted]: [string, DiffRequest] = JSON.parse(key)
    void window.api.glidebox?.git
      .diff(path, wanted)
      .then((files) => current && setLoaded({ key, files, error: null }))
      .catch((error) => {
        if (current) {
          const said = extractIpcErrorMessage(error, 'This change cannot be shown.')
          setLoaded({ key, files: [], error: said })
        }
      })
    return () => {
      current = false
    }
  }, [key, when])
  return loaded?.key === key ? loaded : null
}
