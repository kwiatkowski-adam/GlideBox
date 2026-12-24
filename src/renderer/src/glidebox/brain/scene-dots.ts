import {
  BufferAttribute,
  BufferGeometry,
  LineSegments,
  Points,
  ShaderMaterial,
  type Scene
} from 'three'
import { LINE_FRAGMENT, LINE_VERTEX, POINT_FRAGMENT, POINT_VERTEX } from './scene-paint'
import type { SceneData, SceneLook } from './scene-types'

const FADED = 0.12
const FAINT_LINE = 0.06
export const PULSE_MS = 1900

const attribute = (geometry: BufferGeometry, name: string, values: Float32Array, size = 1): void =>
  void geometry.setAttribute(name, new BufferAttribute(values, size))

const changed = (geometry: BufferGeometry, name: string): void => {
  const values = geometry.getAttribute(name)
  if (values) {
    values.needsUpdate = true
  }
}

/** The dots, the lines between them and the way of an agent: where they are and how bright. */
export class SceneDots {
  data: SceneData = { nodes: [], links: new Int32Array() }
  look: SceneLook | null = null
  /** The biggest first. */
  order: number[] = []
  numbers = new Map<string, number>()
  positions = new Float32Array()
  /** Where the layout wants them; the dots glide there. */
  wanted: Float32Array = new Float32Array()
  sizes = new Float32Array()
  shown = new Float32Array()
  glow = new Float32Array()
  readonly lit = new Map<number, number>()
  matching: ReadonlySet<number> | null = null
  steps: number[] = []
  hovered = -1
  /** The layout answered at least once. */
  placed = false
  private neighbors: Set<number>[] = []
  private tints = new Float32Array()
  private strengths = new Float32Array()
  private lineShown = new Float32Array()
  private readonly points: Points<BufferGeometry, ShaderMaterial>
  private readonly lines: LineSegments<BufferGeometry, ShaderMaterial>
  private readonly trail: LineSegments<BufferGeometry, ShaderMaterial>

  constructor(
    scene: Scene,
    uniforms: Record<string, { value: unknown }>,
    private readonly calm: boolean
  ) {
    const material = (vertexShader: string, fragmentShader: string, solid: boolean) =>
      new ShaderMaterial({
        vertexShader,
        fragmentShader,
        uniforms,
        transparent: true,
        depthTest: solid,
        depthWrite: solid
      })
    this.lines = new LineSegments(new BufferGeometry(), material(LINE_VERTEX, LINE_FRAGMENT, false))
    this.trail = new LineSegments(new BufferGeometry(), material(LINE_VERTEX, LINE_FRAGMENT, false))
    this.points = new Points(new BufferGeometry(), material(POINT_VERTEX, POINT_FRAGMENT, true))
    ;[this.lines, this.trail, this.points].forEach((object, i) => {
      object.renderOrder = i
      // Their size changes all the time, and they are never out of sight as a whole.
      object.frustumCulled = false
      scene.add(object)
    })
  }

  /** Answers with where the layout starts: known nodes stay where they are. */
  setData(data: SceneData): Float32Array {
    const before = this.numbers
    const old = this.positions
    const n = data.nodes.length
    this.data = data
    this.numbers = new Map(data.nodes.map(({ ref }, i) => [ref, i]))
    this.neighbors = data.nodes.map(() => new Set())
    for (let i = 0; i < data.links.length; i += 2) {
      this.neighbors[data.links[i]]?.add(data.links[i + 1])
      this.neighbors[data.links[i + 1]]?.add(data.links[i])
    }
    const start = new Float32Array(n * 3).fill(Number.NaN)
    data.nodes.forEach(({ ref }, i) => {
      const was = before.get(ref)
      if (was !== undefined && this.placed) {
        start.set(old.subarray(was * 3, was * 3 + 3), i * 3)
      }
    })
    this.placed = false
    this.positions = start.map((value) => (Number.isNaN(value) ? 0 : value))
    this.wanted = this.positions.slice()
    this.order = data.nodes.map((_, i) => i)
    this.shown = new Float32Array(n).fill(1)
    this.glow = new Float32Array(n)
    this.sizes = new Float32Array(n)
    this.tints = new Float32Array(n)
    this.strengths = new Float32Array(n).fill(1)
    this.look = null
    this.lit.clear()
    this.steps = []
    this.hovered = -1
    this.matching = null

    this.points.geometry.dispose()
    const points = (this.points.geometry = new BufferGeometry())
    attribute(points, 'position', this.positions, 3)
    attribute(points, 'kind', this.tints)
    attribute(points, 'size', this.sizes)
    attribute(points, 'strength', this.strengths)
    attribute(points, 'shown', this.shown)
    attribute(points, 'glow', this.glow)
    this.lines.geometry.dispose()
    const lines = (this.lines.geometry = new BufferGeometry())
    this.lineShown = new Float32Array(data.links.length)
    attribute(lines, 'position', new Float32Array(data.links.length * 3), 3)
    attribute(lines, 'shown', this.lineShown)
    this.drawTrail()
    return start
  }

  setLook(look: SceneLook): void {
    if (look.sizes.length !== this.sizes.length) {
      return
    }
    const first = this.look === null
    this.look = look
    this.order.sort((a, b) => look.sizes[b] - look.sizes[a])
    this.tints.set(look.colors)
    changed(this.points.geometry, 'kind')
    if (first) {
      this.sizes.set(look.sizes)
      this.strengths.set(look.strengths)
    }
  }

  /** New places from the layout, except for a node that is `held`: the pointer knows better. */
  setPositions(positions: Float32Array, held: number): boolean {
    if (positions.length !== this.positions.length) {
      return false
    }
    this.wanted = positions
    if (held >= 0) {
      this.wanted.set(this.positions.subarray(held * 3, held * 3 + 3), held * 3)
    }
    if (!this.placed || this.calm) {
      this.positions.set(positions)
      this.placed = true
      this.drawTrail()
    }
    return true
  }

  put(node: number, at: readonly number[]): void {
    this.positions.set(at, node * 3)
    this.wanted.set(at, node * 3)
  }

  setSteps(refs: readonly string[]): void {
    this.steps = refs.flatMap((ref) => this.numbers.get(ref) ?? [])
    this.drawTrail()
  }

  /** How far the farthest dot is from the middle. */
  reach(): number {
    let far = 60
    for (const value of this.positions) {
      far = Math.max(far, Math.abs(value))
    }
    return far
  }

  /** Dots follow the layout; lines follow the dots. */
  glide(): boolean {
    let moving = false
    const { positions, wanted } = this
    for (let i = 0; i < positions.length; i++) {
      const step = wanted[i] - positions[i]
      if (Math.abs(step) > 0.05) {
        positions[i] += step * 0.3
        moving = true
      }
    }
    const ends = this.lines.geometry.getAttribute('position')?.array
    this.data.links.forEach((node, i) => {
      if (ends) {
        ends[i * 3] = positions[node * 3]
        ends[i * 3 + 1] = positions[node * 3 + 1]
        ends[i * 3 + 2] = positions[node * 3 + 2]
      }
    })
    changed(this.lines.geometry, 'position')
    changed(this.points.geometry, 'position')
    if (moving && this.steps.length > 1) {
      this.drawTrail()
    }
    return moving
  }

  /** Who is in the light: the dot under the pointer and its neighbours, else what matches, else all. */
  shade(now: number): boolean {
    const { hovered, look } = this
    const near = this.neighbors[hovered]
    const isLit = (i: number): boolean =>
      near ? i === hovered || near.has(i) : (this.matching?.has(i) ?? true)
    const speed = this.calm ? 1 : 0.22
    let changing = false
    const ease = (values: Float32Array, i: number, to: number): void => {
      const step = to - values[i]
      values[i] += step * speed
      changing ||= Math.abs(step) > 0.01
    }
    for (let i = 0; i < this.shown.length; i++) {
      ease(this.shown, i, isLit(i) ? 1 : FADED)
      if (look) {
        ease(this.sizes, i, look.sizes[i])
        ease(this.strengths, i, look.strengths[i])
      }
      const since = this.lit.get(i)
      const left = since === undefined ? 0 : 1 - (now - since) / PULSE_MS
      this.glow[i] = Math.max(0, left)
      if (since !== undefined && left <= 0) {
        this.lit.delete(i)
      }
    }
    const usual = look?.lines ?? 0.5
    const { links } = this.data
    for (let i = 0; i < links.length; i += 2) {
      const [a, b] = [links[i], links[i + 1]]
      const lit = near ? a === hovered || b === hovered : isLit(a) && isLit(b)
      ease(this.lineShown, i, lit ? (near ? 1 : usual) : FAINT_LINE)
      this.lineShown[i + 1] = this.lineShown[i]
    }
    for (const name of ['shown', 'glow', 'size', 'strength']) {
      changed(this.points.geometry, name)
    }
    changed(this.lines.geometry, 'shown')
    return changing
  }

  private drawTrail(): void {
    const pairs = this.steps.slice(1).map((to, i) => [this.steps[i], to])
    const at = new Float32Array(pairs.length * 6)
    const shown = new Float32Array(pairs.length * 2)
    pairs.forEach(([from, to], i) => {
      at.set(this.positions.subarray(from * 3, from * 3 + 3), i * 6)
      at.set(this.positions.subarray(to * 3, to * 3 + 3), i * 6 + 3)
      // The newest steps are the clearest.
      shown.fill(Math.max(0.3, 1 - 0.09 * (pairs.length - 1 - i)), i * 2, i * 2 + 2)
    })
    this.trail.geometry.dispose()
    this.trail.geometry = new BufferGeometry()
    attribute(this.trail.geometry, 'position', at, 3)
    attribute(this.trail.geometry, 'shown', shown)
  }

  close(): void {
    for (const { geometry, material } of [this.points, this.lines, this.trail]) {
      geometry.dispose()
      material.dispose()
    }
  }
}
