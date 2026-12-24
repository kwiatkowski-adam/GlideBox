import { useMemo } from 'react'
import type { BrainGraph } from '../../../../shared/glidebox/brain/brain-types'
import { choose, useTab } from './brain-actions'
import { Empty, KindIcon, plural } from './BrainParts'

/** The graph in words, for screen readers and for anyone who prefers a list. */
export function LinkList({ graph }: { graph: BrainGraph }): React.JSX.Element {
  const tab = useTab()
  const query = tab.state.query.trim().toLowerCase()
  const titles = useMemo(() => new Map(graph.nodes.map(({ ref, title }) => [ref, title])), [graph])
  const linksOf = useMemo(() => {
    const to = new Map<string, string[]>()
    for (const { from, to: target } of graph.links) {
      to.set(from, [...(to.get(from) ?? []), target])
    }
    return to
  }, [graph])
  const rows = graph.nodes
    .filter(({ ref, title }) => (query ? title.toLowerCase().includes(query) : linksOf.has(ref)))
    .toSorted((a, b) => (linksOf.get(b.ref)?.length ?? 0) - (linksOf.get(a.ref)?.length ?? 0))
  return rows.length === 0 ? (
    <Empty title={query ? 'Nothing matches' : 'Nothing is linked yet'} />
  ) : (
    <ul className="gbf-scroll scrollbar-sleek gbb-problems" tabIndex={0} aria-label="Links">
      {rows.slice(0, 1000).map(({ ref, kind, title }) => (
        <li key={ref}>
          <KindIcon kind={kind} />
          <span className="gbb-names">
            <button
              type="button"
              className="gbb-link"
              dir="auto"
              data-ref={ref}
              onClick={() => void choose(tab, ref)}
            >
              {title}
            </button>
            <small className="gbb-links">
              {linksOf.has(ref) ? 'Links to ' : 'No links'}
              {linksOf.get(ref)?.map((target) => (
                <button
                  key={target}
                  type="button"
                  className="gbb-link"
                  dir="auto"
                  onClick={() => void choose(tab, target)}
                >
                  {titles.get(target) ?? target}
                </button>
              ))}
            </small>
          </span>
          <small>{plural(linksOf.get(ref)?.length ?? 0, 'link')}</small>
        </li>
      ))}
    </ul>
  )
}
