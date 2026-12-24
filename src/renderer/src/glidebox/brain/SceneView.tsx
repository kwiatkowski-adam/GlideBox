import { useEffect, useRef, useState } from 'react'
import { Maximize, Minus, Plus } from 'lucide-react'
import type { Forces, LayoutOrder } from './layout-job'
import type { BrainScene } from './scene'
import type { SceneData, SceneLook } from './scene-types'
import { Tool, Waiting } from './BrainParts'

const NONE: readonly string[] = []
const library = async () => await import('./scene')

/** Draws a graph once its library is loaded. A hidden tab draws nothing, and after a minute holds no graphics
 *  memory. */
export function SceneView({
  label,
  data,
  look,
  forces,
  flat,
  live,
  matching = null,
  chosen = null,
  steps = NONE,
  lit = NONE,
  onPick,
  onFail
}: {
  label: string
  data: SceneData
  look: SceneLook
  forces: Forces
  flat: boolean
  live: boolean
  matching?: ReadonlySet<string> | null
  chosen?: string | null
  /** The way an agent took, in order. */
  steps?: readonly string[]
  /** What it got last; a new list lights up. */
  lit?: readonly string[]
  onPick: (ref: string | null) => void
  /** This computer cannot draw it. */
  onFail: () => void
}): React.JSX.Element {
  const host = useRef<HTMLDivElement | null>(null)
  const layout = useRef<Worker | null>(null)
  const [scene, setScene] = useState<BrainScene | null>(null)
  const callbacks = useRef({ onPick, onFail })
  useEffect(() => {
    callbacks.current = { onPick, onFail }
  })
  const order = (what: LayoutOrder): void => layout.current?.postMessage(what)

  const wanted = useLinger(live)
  useEffect(() => {
    const element = host.current
    if (!wanted || !element) {
      return
    }
    let made: BrainScene | null = null
    let current = true
    library()
      .then(({ BrainScene }) => {
        if (!current) {
          return
        }
        made = new BrainScene(element, {
          pick: (picked) => callbacks.current.onPick(picked),
          drag: (node, at) => order({ drag: node, at })
        })
        setScene(made)
      })
      .catch((error) => {
        console.warn('[glidebox] the Brain could not draw its graph', error)
        callbacks.current.onFail()
      })
    return () => {
      current = false
      made?.close()
      setScene(null)
    }
  }, [wanted])

  useEffect(() => scene?.setFlat(flat), [scene, flat])
  const { sizes } = look
  const start = useRef({ forces, sizes })
  useEffect(() => {
    start.current.forces = forces
    order({ forces })
  }, [forces])
  useEffect(() => {
    start.current.sizes = sizes
    order({ sizes })
  }, [sizes])
  useEffect(() => {
    if (!scene) {
      return
    }
    // Beside the window's own work, and there for as long as someone may pull at a dot.
    const worker = new Worker(new URL('./layout.worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = ({ data: positions }: MessageEvent<Float32Array>) =>
      scene.setPositions(positions)
    layout.current = worker
    order({
      start: {
        flat,
        start: scene.setData(data),
        links: data.links,
        ...start.current,
        quiet: matchMedia('(prefers-reduced-motion: reduce)').matches
      }
    })
    return () => {
      layout.current = null
      worker.terminate()
    }
  }, [scene, data, flat])
  // All of these come after the data they are about.
  useEffect(() => scene?.setLook(look), [scene, look, data, flat])
  useEffect(() => scene?.setMatching(matching), [scene, matching, data, flat])
  useEffect(() => scene?.setChosen(chosen), [scene, chosen, data, flat])
  useEffect(() => scene?.setSteps(steps), [scene, steps, data, flat])
  useEffect(() => scene?.pulse(lit), [scene, lit])
  useEffect(() => scene?.setVisible(live), [scene, live])

  return (
    <div className="gbb-scene">
      <div ref={host} className="gbb-scene-host" role="img" aria-label={label} />
      {scene ? (
        <div className="gbb-zoom">
          <Tool label="Closer" onClick={() => scene.zoom(1.35)}>
            <Plus />
          </Tool>
          <Tool label="Further away" onClick={() => scene.zoom(1 / 1.35)}>
            <Minus />
          </Tool>
          <Tool label="Show everything" onClick={() => scene.refit()}>
            <Maximize />
          </Tool>
        </div>
      ) : (
        <Waiting />
      )}
    </div>
  )
}

const LINGER_MS = 60_000

/** Stays on for a minute after `on` ends, so a look at another tab does not cost the view its place. */
function useLinger(on: boolean): boolean {
  const [lingers, setLingers] = useState(on)
  useEffect(() => {
    const timer = setTimeout(() => setLingers(on), on ? 0 : LINGER_MS)
    return () => clearTimeout(timer)
  }, [on])
  return on || lingers
}
