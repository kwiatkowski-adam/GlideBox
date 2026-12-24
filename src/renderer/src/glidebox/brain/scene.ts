// Draws entries as dots and links as lines, flat or in space, with two draw calls for any number of them.
import { Scene, WebGLRenderer } from 'three'
import { pointAt, SceneCamera } from './scene-camera'
import { PULSE_MS, SceneDots } from './scene-dots'
import { drawNames, spotOf, type Spot } from './scene-names'
import { fontOf, readColors, type SceneColors } from './scene-paint'
import { listenToPointer } from './scene-pointer'
import type { SceneData, SceneLook } from './scene-types'

export class BrainScene {
  private readonly renderer: WebGLRenderer
  private readonly scene = new Scene()
  private readonly view: SceneCamera
  private readonly dots: SceneDots
  private readonly labels: CanvasRenderingContext2D | null
  private readonly uniforms: Record<string, { value: unknown }>
  private readonly calm = matchMedia('(prefers-reduced-motion: reduce)').matches
  private chosen = -1
  private held: { node: number; depth: number; moved: boolean } | null = null
  private visible = false
  private frame = 0
  private busyUntil = 0
  colors: SceneColors
  font: string
  /** How wide each name is, kept from one picture to the next. */
  readonly widths = new Map<string, number>()
  private readonly stops: (() => void)[] = []

  constructor(
    private readonly host: HTMLElement,
    private readonly on: {
      pick: (ref: string | null) => void
      /** A node is pulled somewhere, or let go. */
      drag: (node: number, at: [number, number, number] | null) => void
    }
  ) {
    this.renderer = new WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: 'low-power'
    })
    this.colors = readColors(host)
    this.font = fontOf(host)
    this.uniforms = {
      scale: { value: 1 },
      ratio: { value: devicePixelRatio },
      dots: { value: 1 },
      ball: { value: 0 },
      near: { value: 0 },
      depth: { value: 1 },
      ...Object.fromEntries(Object.entries(this.colors).map(([name, value]) => [name, { value }]))
    }
    this.dots = new SceneDots(this.scene, this.uniforms, this.calm)
    const canvas = this.renderer.domElement
    const over = document.createElement('canvas')
    this.labels = over.getContext('2d')
    canvas.className = 'gbb-canvas'
    over.className = 'gbb-canvas gbb-canvas-labels'
    host.append(canvas, over)
    this.view = new SceneCamera(canvas, this.calm, () => this.wake())
    this.listen(canvas)
  }

  private listen(canvas: HTMLCanvasElement): void {
    const resize = new ResizeObserver(() => this.resize())
    resize.observe(this.host)
    const theme = new MutationObserver(() => this.recolor())
    theme.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class', 'style']
    })
    const style = document.getElementById('glidebox-style')
    if (style) {
      theme.observe(style, { childList: true })
    }
    const pointer = listenToPointer(this.host, canvas, {
      grab: (event) => {
        // In space the pointer turns the picture; most of it is dots, so pulling one takes Alt.
        const pulls = event.button === 0 && (this.view.flat || event.altKey)
        const node = pulls ? this.nodeAt(event, 1) : -1
        if (node < 0) {
          return false
        }
        // On a dot the pointer pulls the dot, not the picture.
        this.view.controls.enabled = false
        const depth = this.view.depthOf(pointAt(this.dots.positions, node))
        this.held = { node, depth, moved: false }
        return true
      },
      pull: (event) => this.pull(event),
      letGo: () => {
        if (this.held?.moved) {
          this.on.drag(this.held.node, null)
        }
        this.held = null
        this.view.controls.enabled = true
      },
      hover: (event) => this.hover(event ? this.nodeAt(event) : -1),
      click: (event) => {
        const node = this.nodeAt(event)
        this.on.pick(node < 0 ? null : this.dots.data.nodes[node].ref)
      }
    })
    this.stops.push(
      () => resize.disconnect(),
      () => theme.disconnect(),
      pointer
    )
  }

  private pull(event: PointerEvent): void {
    const { held } = this
    if (!held) {
      return
    }
    held.moved = true
    this.view.takeOver()
    const box = this.host.getBoundingClientRect()
    const to = this.view.placeAt(event.clientX - box.left, event.clientY - box.top, held.depth)
    const at: [number, number, number] = [to.x, to.y, this.view.flat ? 0 : to.z]
    this.dots.put(held.node, at)
    this.on.drag(held.node, at)
    this.wake(200)
  }

  // ---- What it shows

  /** Answers with where the layout starts: known nodes stay where they are. */
  setData(data: SceneData): Float32Array {
    this.held = null
    this.view.controls.enabled = true
    return this.dots.setData(data)
  }

  setLook(look: SceneLook): void {
    this.dots.setLook(look)
    this.uniforms.dots.value = look.dots
    this.wake(600)
  }

  setPositions(positions: Float32Array): void {
    if (!this.dots.setPositions(positions, this.held?.moved ? this.held.node : -1)) {
      return
    }
    if (!this.view.touched) {
      this.fit()
    }
    this.wake(300)
  }

  setFlat(flat: boolean): void {
    this.uniforms.ball.value = flat ? 0 : 1
    this.view.setFlat(flat)
    this.refit()
  }

  setVisible(visible: boolean): void {
    this.visible = visible
    if (visible) {
      this.resize()
      this.wake()
    } else {
      cancelAnimationFrame(this.frame)
      this.frame = 0
    }
  }

  /** Dims all others and brings these into view; null shows everything. */
  setMatching(refs: ReadonlySet<string> | null): void {
    const { dots } = this
    const had = dots.matching !== null
    // A pointer that only rests there must not hide what was searched for.
    dots.hovered = -1
    dots.matching = refs && new Set([...refs].flatMap((ref) => dots.numbers.get(ref) ?? []))
    if (dots.placed && dots.matching && dots.matching.size > 0) {
      this.view.goTo([...dots.matching].map((node) => pointAt(dots.wanted, node)))
    } else if (had && !refs) {
      this.refit()
    }
    this.wake(400)
  }

  setChosen(ref: string | null): void {
    this.chosen = ref === null ? -1 : (this.dots.numbers.get(ref) ?? -1)
    this.showChosen()
    this.wake(400)
  }

  /** Goes to the open entry when it is out of sight. */
  private showChosen(): void {
    if (this.dots.placed && this.chosen >= 0 && !this.isSeen(this.chosen)) {
      this.view.goTo([pointAt(this.dots.wanted, this.chosen)], true)
    }
  }

  /** Lights up what an agent just got. */
  pulse(refs: readonly string[]): void {
    const now = performance.now()
    for (const ref of refs) {
      const node = this.dots.numbers.get(ref)
      if (node !== undefined) {
        this.dots.lit.set(node, now)
      }
    }
    this.wake(PULSE_MS + 100)
  }

  /** The way through the entries an agent opened, in order. */
  setSteps(refs: readonly string[]): void {
    const { dots, view } = this
    dots.setSteps(refs)
    if (dots.placed && !view.touched && !this.mustSee().every(this.isSeen)) {
      this.fit()
    }
    this.wake(400)
  }

  zoom(by: number): void {
    this.view.zoom(by)
    this.wake()
  }

  /** The open entry and where the agent was last. */
  private readonly mustSee = (): number[] =>
    [this.chosen, ...this.dots.steps.slice(-5)].filter((node) => node >= 0)

  private readonly isSeen = (node: number): boolean => this.view.sees(this.onScreen(node))

  private fit(): void {
    this.view.fit(this.dots.wanted, this.mustSee())
  }

  refit(): void {
    this.view.touched = false
    this.fit()
    this.wake()
  }

  // ---- Drawing

  /** Draws at least once, and goes on for `ms`. Nothing is drawn while nothing moves. */
  private wake(ms = 0): void {
    this.busyUntil = Math.max(this.busyUntil, performance.now() + ms)
    if (this.visible && this.frame === 0) {
      this.frame = requestAnimationFrame(this.draw)
    }
  }

  private readonly draw = (): void => {
    this.frame = 0
    const now = performance.now()
    const { view, dots, uniforms } = this
    const moving = dots.glide()
    const changing = dots.shade(now)
    const travels = view.step(now)
    const size = view.flat ? 0 : dots.reach()
    uniforms.near.value = view.flat
      ? 1e9
      : view.camera.position.distanceTo(view.controls.target) - size
    uniforms.depth.value = Math.max(1, 2 * size)
    if (dots.placed) {
      this.renderer.render(this.scene, view.camera)
      if (this.labels) {
        drawNames(this.labels, view, dots, this.chosen, this)
      }
    }
    if (moving || changing || travels || now < this.busyUntil) {
      this.wake()
    }
  }

  private readonly onScreen = (node: number): Spot | null => spotOf(this.view, this.dots, node)

  private nodeAt(event: PointerEvent, spare = 6): number {
    const box = this.host.getBoundingClientRect()
    const x = event.clientX - box.left
    const y = event.clientY - box.top
    let best = -1
    let nearest = Infinity
    for (let i = 0; i < this.dots.data.nodes.length; i++) {
      const spot = this.onScreen(i)
      const distance = spot ? Math.hypot(spot.x - x, spot.y - y) - spot.r : Infinity
      // A few pixels around it count too: many dots are smaller than a finger or a shaky hand.
      if (distance < spare && distance < nearest) {
        nearest = distance
        best = i
      }
    }
    return best
  }

  private hover(node: number): void {
    if (node !== this.dots.hovered) {
      this.dots.hovered = node
      this.renderer.domElement.style.cursor = node < 0 ? '' : 'pointer'
      this.wake(300)
    }
  }

  // ---- Size, theme and end

  private resize(): void {
    const { clientWidth, clientHeight } = this.host
    // A hidden tab measures zero, which says nothing about its shape.
    if (clientWidth === 0 || clientHeight === 0) {
      return
    }
    this.renderer.setPixelRatio(devicePixelRatio)
    this.renderer.setSize(clientWidth, clientHeight)
    const over = this.labels?.canvas
    if (over) {
      over.width = clientWidth * devicePixelRatio
      over.height = clientHeight * devicePixelRatio
    }
    this.view.resize(clientWidth, clientHeight)
    this.uniforms.scale.value = this.view.scale
    this.uniforms.ratio.value = devicePixelRatio
    if (this.view.touched) {
      this.view.camera.updateMatrixWorld()
      this.showChosen()
    } else {
      this.fit()
    }
    this.wake()
  }

  private recolor(): void {
    this.colors = readColors(this.host)
    this.font = fontOf(this.host)
    this.widths.clear()
    for (const [name, color] of Object.entries(this.colors)) {
      this.uniforms[name].value = color
    }
    this.wake()
  }

  /** Gives the graphics memory back; a page may only hold a few such canvases. */
  close(): void {
    this.setVisible(false)
    this.stops.forEach((stop) => stop())
    this.view.controls.dispose()
    this.dots.close()
    this.renderer.dispose()
    this.renderer.forceContextLoss()
    this.host.replaceChildren()
  }
}
