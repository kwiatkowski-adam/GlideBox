// Where the points of the graph go. Its own file so it can run in a worker and be measured alone.
import {
  forceCollide,
  forceLink,
  forceManyBody,
  forceSimulation,
  forceX,
  forceY,
  forceZ,
  type Point,
  type Simulation
} from 'd3-force-3d'

/** Each from 0 to 1, with 0.5 as the usual. */
export type Forces = { center: number; repel: number; distance: number }

export type LayoutJob = {
  flat: boolean
  /** Three numbers for each point; NaN where it has no place yet. */
  start: Float32Array
  /** Pairs of point numbers. */
  links: Int32Array
  forces: Forces
  /** How big each dot is drawn. */
  sizes: Float32Array
  /** Only the settled layout, for people who asked for less motion. */
  quiet: boolean
}

export type LayoutOrder =
  | { start: LayoutJob }
  | { forces: Forces }
  | { sizes: Float32Array }
  /** A point held by the pointer, or let go when `at` is null. */
  | { drag: number; at: [number, number, number] | null }

/** How big a dot is for a number of links. */
export const radiusOf = (links: number): number =>
  Math.min(21, Math.max(4.4, 3 * Math.sqrt(links + 1)))

const GOLDEN = Math.PI * (3 - Math.sqrt(5))
const FRAME_MS = 16
/** Worked out before anything is shown, so the graph opens as a graph and not as a heap. */
const HEAD_START_MS = 260

/** Factor 1 at the middle of a slider, `most` at its end. */
const factor = (value: number, most: number): number => most ** (2 * value - 1)

export class Layout {
  private readonly points: Point[]
  private readonly simulation: Simulation<Point>
  private timer: ReturnType<typeof setTimeout> | undefined

  constructor(
    private readonly job: LayoutJob,
    private readonly say: (positions: Float32Array) => void
  ) {
    const { start, flat, links } = job
    const n = start.length / 3
    let known = 0
    this.points = Array.from({ length: n }, (_, i): Point => {
      const [x, y, z] = start.subarray(i * 3, i * 3 + 3)
      if (!Number.isNaN(x)) {
        known++
        // Leaving 2D, all points lie in one plane, and no force would ever move them out of it.
        return { x, y, z: flat ? 0 : z || Math.sin(i * 7.3) * 6 * Math.sqrt(n) }
      }
      const r = 11 * Math.sqrt(i + 0.5)
      const up = flat ? 0 : 1 - 2 * ((i * 0.618034) % 1)
      const side = Math.sqrt(1 - up * up)
      return { x: r * side * Math.cos(GOLDEN * i), y: r * side * Math.sin(GOLDEN * i), z: r * up }
    })
    this.simulation = forceSimulation(this.points, flat ? 2 : 3)
      .stop()
      .alphaDecay(n > 1500 ? 0.035 : 0.02)
      .alpha(known > n / 2 ? 0.35 : 1)
    this.linked = new Uint16Array(n)
    this.pairs = Array.from({ length: links.length / 2 }, (_, i) => ({
      source: links[2 * i],
      target: links[2 * i + 1]
    }))
    for (const end of links) {
      this.linked[end]++
    }
    this.push(job.forces)
    this.run(true)
  }

  private readonly linked: Uint16Array
  private readonly pairs: { source: number; target: number }[]

  private push({ center, repel, distance }: Forces): void {
    const pull = 0.06 * factor(center, 5)
    // Uneven, so the ones without links scatter around the rest instead of standing in a circle.
    const own = (_: Point, i: number): number =>
      this.linked[i]
        ? pull
        : pull * (1 + 2.4 * ((Math.abs(Math.sin(i * 12.9898)) * 43758.5453) % 1))
    this.simulation
      // The force writes points into the pairs it gets, so each one needs its own.
      .force(
        'link',
        forceLink(this.pairs.map((pair) => ({ ...pair }))).distance(26 * factor(distance, 5))
      )
      .force(
        'push',
        forceManyBody()
          .strength(-62 * factor(repel, 6))
          .theta(1)
      )
      // A big graph is seen from further away, where dots take more of the room between them.
      .force(
        'collide',
        forceCollide(
          (_, i) => (this.job.sizes[i] ?? 4.4) * (this.points.length > 1500 ? 1.9 : 1.2) + 1
        )
      )
      .force('x', forceX().strength(own))
      .force('y', forceY().strength(own))
      .force('z', this.job.flat ? null : forceZ().strength(own))
  }

  setSizes(sizes: Float32Array): void {
    // The same sizes come again with every new colour.
    if (
      sizes.length === this.points.length &&
      sizes.some((size, i) => size !== this.job.sizes[i])
    ) {
      this.job.sizes = sizes
      this.setForces(this.job.forces, 0.25)
    }
  }

  setForces(forces: Forces, heat = 0.4): void {
    this.job.forces = forces
    this.push(forces)
    this.simulation.alpha(Math.max(this.simulation.alpha(), heat))
    this.run()
  }

  drag(index: number, at: [number, number, number] | null): void {
    const point = this.points[index]
    if (!point) {
      return
    }
    const [x, y, z] = at ?? [null, null, null]
    Object.assign(point, { fx: x, fy: y, fz: this.job.flat ? null : z })
    // Its neighbours follow for as long as it is held.
    this.simulation.alphaTarget(at ? 0.25 : 0)
    if (at) {
      this.simulation.alpha(Math.max(this.simulation.alpha(), 0.2))
    }
    this.run()
  }

  stop(): void {
    clearTimeout(this.timer)
    this.timer = undefined
  }

  private places(): Float32Array {
    const out = new Float32Array(this.points.length * 3)
    this.points.forEach(({ x = 0, y = 0, z = 0 }, i) => out.set([x, y, z], i * 3))
    return out
  }

  private run(fresh = false): void {
    if (this.timer !== undefined) {
      return
    }
    const { simulation } = this
    const moves = (): boolean => simulation.alpha() > simulation.alphaMin()
    if (this.job.quiet) {
      // A held point never settles, so its neighbours come along once it is let go.
      simulation.alphaTarget(0)
      while (moves()) {
        simulation.tick()
      }
      this.say(this.places())
      return
    }
    if (fresh) {
      const end = performance.now() + HEAD_START_MS
      while (moves() && performance.now() < end) {
        simulation.tick()
      }
    }
    const step = (): void => {
      const began = performance.now()
      simulation.tick()
      this.say(this.places())
      this.timer = moves()
        ? setTimeout(step, Math.max(0, FRAME_MS - (performance.now() - began)))
        : undefined
    }
    step()
  }
}
