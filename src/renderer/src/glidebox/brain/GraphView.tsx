import { useEffect, useMemo, useRef, useState } from 'react'
import { List, Settings2 } from 'lucide-react'
import type {
  BrainGraph,
  BrainItem,
  BrainStats,
  BrainUse
} from '../../../../shared/glidebox/brain/brain-types'
import { choose, useItems, useStats, useTab } from './brain-actions'
import { brain, patchBrainTab, showView, useAsk } from './brain-state'
import {
  Answer,
  Choices,
  count,
  Empty,
  kindOf,
  GRAPH_KINDS,
  plural,
  Tool,
  useProjectName
} from './BrainParts'
import { GraphPanel, Legend, useGraphOptions } from './GraphControls'
import { radiusOf } from './layout-job'
import { useSettled } from './LibraryView'
import { LinkList } from './LinkList'
import { ReplayBar, useReplay } from './Replay'
import type { SceneData, SceneLook } from './scene-types'
import { SceneView } from './SceneView'

const fileOf = (ref: string): string => ref.split('#')[0]
const SHOWN = 100

/** All entries and their links, or the same dots by what agents did with them. */
export function GraphView(): React.JSX.Element {
  const { live } = useTab()
  const [options, change] = useGraphOptions()
  const mind = options.mode === 'mind'
  const uses = useAsk(mind ? 'uses' : null, () => brain().uses(), live).value
  const steps = useMemo(() => (uses ?? []).slice(0, SHOWN).toReversed(), [uses])
  const replay = useReplay(steps)
  return (
    <div className="gbb-list">
      <div className="gbb-subbar">
        <Choices
          label="What to show"
          options={[
            ['graph', 'Graph'],
            ['mind', 'Mind']
          ]}
          value={options.mode}
          onChange={(mode) => change({ mode, list: false })}
        />
        <Choices
          label="View"
          options={[
            ['2d', '2D'],
            ['3d', '3D']
          ]}
          value={options.flat ? '2d' : '3d'}
          onChange={(value) => change({ flat: value === '2d', list: false })}
        />
        <Choices
          label="Projects"
          options={[
            ['one', 'This project'],
            ['all', 'All projects']
          ]}
          value={options.every ? 'all' : 'one'}
          onChange={(value) => change({ every: value === 'all' })}
        />
        {mind ? <small>Strong: used by agents. Faint: not used yet.</small> : null}
        <span className="gbg-space" />
        <Tool
          label="Show as a list"
          aria-pressed={options.list}
          onClick={() => change({ list: !options.list })}
        >
          <List />
        </Tool>
        <Tool
          label="Graph settings"
          aria-pressed={options.panel}
          onClick={() => change({ panel: !options.panel })}
        >
          <Settings2 />
        </Tool>
      </div>
      <GraphScene uses={steps} at={replay.at} mind={mind} controls />
      {mind && !options.list ? <ReplayBar uses={steps} replay={replay} /> : null}
    </div>
  )
}

const NO_USES: readonly BrainUse[] = []

export function GraphScene({
  uses = NO_USES,
  at = 0,
  mind,
  controls = false
}: {
  /** Oldest first. */
  uses?: readonly BrainUse[]
  /** The step that is lit; the ones before it form the way there. */
  at?: number
  mind: boolean
  controls?: boolean
}): React.JSX.Element {
  const { cwd, live, state } = useTab()
  const { every, list } = state.graph
  const graph = useAsk(
    `${every ? 'every graph' : 'graph'} ${cwd}`,
    () => (every ? everyGraph(cwd) : brain().graph(cwd)),
    live
  )
  return (
    <Answer asked={graph}>
      {(found) =>
        list && controls ? (
          <LinkList graph={found} />
        ) : (
          <Drawn graph={found} uses={uses} at={at} mind={mind} controls={controls} />
        )
      }
    </Answer>
  )
}

/** How often agents got each entry, with the parts of a doc added up. */
function usedFiles(stats: BrainStats | undefined): Map<string, number> {
  const used = new Map<string, number>()
  for (const { ref, opened, shown } of stats?.entries ?? []) {
    used.set(fileOf(ref), (used.get(fileOf(ref)) ?? 0) + opened + shown * 0.2)
  }
  return used
}

/** The engine leaves out docs without links; the ones agents used belong in the picture too. */
function useSceneData(graph: BrainGraph, used: ReadonlyMap<string, number>): SceneData {
  const { unlinked, hidden } = useTab().state.graph
  const items = useItems().value
  const more = useMemo(() => {
    const known = new Set(graph.nodes.map(({ ref }) => ref))
    const found = new Map<string, Pick<BrainItem, 'ref' | 'kind' | 'title'>>()
    for (const { ref, kind, title } of items ?? []) {
      const file = fileOf(ref)
      if (!known.has(file) && used.has(file)) {
        found.set(file, { ref: file, kind, title: title.split(' › ')[0] })
      }
    }
    return JSON.stringify([...found.values()])
  }, [graph, items, used])
  const linked = useMemo(() => new Set(graph.links.flatMap(({ from, to }) => [from, to])), [graph])
  // Uses come in all the time; the layout starts again only when they bring a new dot.
  const usedKey = unlinked ? '' : [...used.keys()].sort().join('\n')
  return useMemo(() => {
    const extra: Pick<BrainItem, 'ref' | 'kind' | 'title'>[] = JSON.parse(more)
    const seen = new Set(usedKey.split('\n'))
    const shown = [...graph.nodes, ...extra].filter(
      ({ ref, kind }) => !hidden.includes(kind) && (unlinked || linked.has(ref) || seen.has(ref))
    )
    const numbers = new Map(shown.map(({ ref }, i) => [ref, i]))
    return {
      nodes: shown.map(({ ref, title }) => ({
        ref,
        label: title
      })),
      links: Int32Array.from(
        graph.links.flatMap(({ from, to }) => {
          const [a, b] = [numbers.get(from), numbers.get(to)]
          return a === undefined || b === undefined ? [] : [a, b]
        })
      )
    }
  }, [graph, more, linked, usedKey, unlinked, hidden])
}

/** Which of the colours each dot gets, and what they mean when that is not the kind. */
function useColors(
  graph: BrainGraph,
  data: SceneData
): { colors: Float32Array; names: readonly string[] | null } {
  const { color } = useTab().state.graph
  const projectName = useProjectName()
  return useMemo(() => {
    const nodes = new Map(graph.nodes.map((node) => [node.ref, node]))
    if (color === 'kind') {
      const colors = Float32Array.from(data.nodes, ({ ref }) => GRAPH_KINDS.indexOf(kindOf(ref)))
      return { colors, names: null }
    }
    // Only three: more could not be told apart by everyone, and the names in the graph say the rest.
    const colors = new Float32Array(data.nodes.length)
    const order = [3, 1, 2]
    if (color === 'project') {
      const sizes = new Map<string, number>()
      const owners = data.nodes.map(({ ref }) => nodes.get(ref)?.project ?? null)
      for (const owner of owners) {
        if (owner) {
          sizes.set(owner, (sizes.get(owner) ?? 0) + 1)
        }
      }
      const biggest = [...sizes].sort(([, a], [, b]) => b - a).slice(0, 3)
      owners.forEach((owner, i) => {
        colors[i] = order[biggest.findIndex(([id]) => id === owner)] ?? 0
      })
      return { colors, names: biggest.map(([id]) => projectName(id)) }
    }
    const near = data.nodes.map((): number[] => [])
    for (let i = 0; i < data.links.length; i += 2) {
      near[data.links[i]].push(data.links[i + 1])
      near[data.links[i + 1]].push(data.links[i])
    }
    // One that others hang on alone is a topic of its own, even when a link leads to a bigger one.
    const isCentre = (node: number): boolean =>
      near[node].filter((other) => near[other].length === 1).length > 2
    const hubs = near
      .map((_, i) => i)
      .sort((a, b) => near[b].length - near[a].length)
      .slice(0, 3)
      .filter((hub) => near[hub].length > 2)
    // The biggest last, so it keeps what two of them share.
    hubs.toReversed().forEach((hub) => {
      for (const node of [hub, ...near[hub]]) {
        if (node === hub || !isCentre(node)) {
          colors[node] = order[hubs.indexOf(hub)]
        }
      }
    })
    return { colors, names: hubs.map((hub) => data.nodes[hub].label) }
  }, [graph, data, color, projectName])
}

function useLook(
  data: SceneData,
  used: ReadonlyMap<string, number>,
  mind: boolean,
  colors: Float32Array
): SceneLook {
  const { dots, names } = useTab().state.graph
  return useMemo(() => {
    const degree = new Float32Array(data.nodes.length)
    for (const node of data.links) {
      degree[node] += 1
    }
    const uses = Float32Array.from(data.nodes, ({ ref }) => used.get(ref) ?? 0)
    const most = Math.max(1, ...uses)
    return {
      sizes: mind
        ? uses.map((times) => (times === 0 ? 4 : 6 + 13 * Math.sqrt(times / most)))
        : degree.map(radiusOf),
      strengths: uses.map((times) => (mind && times === 0 ? 0 : 1)),
      colors,
      lines: mind ? 0.3 : 0.62,
      dots: 3 ** (2 * dots - 1),
      names,
      named: mind ? Math.min(15, uses.filter((times) => times > 0).length) : 0
    }
  }, [data, used, mind, dots, names, colors])
}

/** What a search means here: what the engine finds, as in the Library, and every name with these words. */
function useMatches(data: SceneData): { refs: readonly string[] | null; ready: boolean } {
  const { cwd, live, state } = useTab()
  const query = useSettled(state.query)
  const found = useAsk(
    query ? `search ${cwd} ${query}` : null,
    () => brain().search(cwd, query),
    live
  ).value
  const refs = useMemo(() => {
    if (!query) {
      return null
    }
    const shown = new Set(data.nodes.map(({ ref }) => ref))
    const words = query.toLowerCase()
    const named = data.nodes.filter(({ label }) => label.toLowerCase().includes(words))
    const refs = [...named.map(({ ref }) => ref), ...(found ?? []).map(({ ref }) => fileOf(ref))]
    return [...new Set(refs)].filter((ref) => shown.has(ref))
  }, [data, query, found])
  return { refs, ready: query === state.query.trim() && (found !== undefined || !!refs?.length) }
}

function Drawn({
  graph,
  uses,
  at,
  mind,
  controls
}: {
  graph: BrainGraph
  uses: readonly BrainUse[]
  at: number
  mind: boolean
  controls: boolean
}): React.JSX.Element {
  const tab = useTab()
  const { state, live, tabId } = tab
  const [options, change] = useGraphOptions()
  const stats = useStats().value
  const used = useMemo(() => usedFiles(stats), [stats])
  const data = useSceneData(graph, used)
  const { colors, names } = useColors(graph, data)
  const look = useLook(data, used, mind, colors)
  const { center, repel, distance } = options
  const forces = useMemo(() => ({ center, repel, distance }), [center, repel, distance])
  const [fails, setFails] = useState(false)
  const step = mind ? uses[at] : undefined
  const lit = useMemo(() => step?.refs.map(fileOf) ?? [], [step])
  const way = useMemo(
    () =>
      mind
        ? uses
            .slice(Math.max(0, at - 24), at + 1)
            .filter(({ action }) => action === 'read' || action === 'save')
            .flatMap(({ refs }) => refs.map(fileOf))
        : [],
    [uses, at, mind]
  )
  const { refs: matches, ready } = useMatches(data)
  const matching = useMemo(() => matches && new Set(matches), [matches])
  // Enter in the search field goes from one match to the next.
  const { match } = state
  const went = useRef(match)
  useEffect(() => {
    // An Enter pressed before the answer is there waits for it.
    if (match === went.current || (match >= 0 && !ready)) {
      return
    }
    went.current = match
    if (match >= 0 && matches && matches.length > 0) {
      void choose(tab, matches[match % matches.length])
    }
  }, [match, ready, matches, tab])
  if (fails) {
    return (
      <Empty title="This computer cannot draw the graph.">
        <button type="button" className="gbb-do" onClick={() => showView(tabId, 'library')}>
          Open the Library
        </button>
      </Empty>
    )
  }
  return (
    <div className="gbb-stage">
      {data.nodes.length === 0 ? (
        <Empty title={graph.nodes.length === 0 ? 'Nothing to draw yet' : 'All dots are hidden'}>
          {graph.nodes.length === 0 ? null : (
            <button
              type="button"
              className="gbb-do"
              onClick={() => change({ hidden: [], unlinked: true })}
            >
              Show all
            </button>
          )}
        </Empty>
      ) : (
        <SceneView
          label={`Graph of ${plural(data.nodes.length, 'entry', 'entries')} and ${plural(data.links.length / 2, 'link')}. “Show as a list” has the same in words.`}
          data={data}
          look={look}
          forces={forces}
          flat={options.flat}
          live={live}
          matching={matching}
          chosen={state.chosen && fileOf(state.chosen)}
          steps={way}
          lit={lit}
          onFail={() => setFails(true)}
          onPick={(ref) => {
            if (ref) {
              void choose(tab, ref)
            } else if (state.chosen && !state.draft) {
              patchBrainTab(tabId, { chosen: null })
            }
          }}
        />
      )}
      {controls && matches ? (
        <p className="gbb-found" role="status">
          {matches.length === 0
            ? `Nothing here matches “${state.query.trim()}”`
            : matches.length === 1
              ? '1 match. Enter opens it.'
              : `${count(matches.length)} matches. Enter goes through them.`}
        </p>
      ) : null}
      {controls ? <Legend names={names} /> : null}
      {controls && options.panel ? <GraphPanel /> : null}
    </div>
  )
}

/** This project's graph with the notes of all others beside it. Docs and memories have names that only mean
 *  something in their own project, so those of others stay out. */
async function everyGraph(cwd: string): Promise<BrainGraph> {
  const [{ projects }, own] = await Promise.all([brain().overview(cwd), brain().graph(cwd)])
  const nodes = new Map(own.nodes.map((node) => [node.ref, node]))
  const links = new Map(own.links.map((link) => [`${link.from} ${link.to}`, link]))
  for (const { root } of projects) {
    // One after the other: each may have to look through a project's files.
    const graph = await brain()
      .graph(root)
      // A project whose folder is gone still has its notes in the others' lists.
      .catch((): BrainGraph => ({ nodes: [], links: [] }))
    for (const node of graph.nodes) {
      if ((node.kind === 'note' || node.kind === 'skill') && !nodes.has(node.ref)) {
        nodes.set(node.ref, node)
      }
    }
    for (const link of graph.links) {
      if (nodes.has(link.from) && nodes.has(link.to)) {
        links.set(`${link.from} ${link.to}`, link)
      }
    }
  }
  return { nodes: [...nodes.values()], links: [...links.values()] }
}
