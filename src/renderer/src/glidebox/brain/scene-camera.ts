import { Box3, MOUSE, PerspectiveCamera, TOUCH, Vector3 } from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'

const FIELD = 40
const SLOPE = Math.tan((FIELD * Math.PI) / 360)
const TURN_MS = 30_000
const EDGE = 40
const NEAREST_FIT = 330

export const pointAt = (positions: Float32Array, node: number): Vector3 =>
  new Vector3().fromArray(positions, node * 3)

/** Where the graph is seen from, by hand or on the way to something. */
export class SceneCamera {
  readonly camera = new PerspectiveCamera(FIELD, 1, 1, 60_000)
  readonly controls: OrbitControls
  flat = true
  /** Someone chose this view, so new positions leave it alone. */
  touched = false
  width = 1
  height = 1
  /** Pixels for one unit at a distance of one. */
  scale = 1
  private goal: { target: Vector3; distance: number } | null = null
  private turnsUntil = 0

  constructor(
    canvas: HTMLCanvasElement,
    private readonly calm: boolean,
    changed: () => void
  ) {
    this.controls = new OrbitControls(this.camera, canvas)
    this.controls.enableDamping = !calm
    this.controls.dampingFactor = 0.14
    this.controls.zoomToCursor = true
    this.controls.autoRotateSpeed = 0.7
    this.controls.addEventListener('change', changed)
    this.controls.addEventListener('start', () => this.takeOver())
    canvas.addEventListener('wheel', () => (this.goal = null), { passive: true })
  }

  /** From here on a person moves it. */
  takeOver(): void {
    this.touched = true
    this.turnsUntil = 0
    this.goal = null
  }

  setFlat(flat: boolean): void {
    this.flat = flat
    this.controls.enableRotate = !flat
    this.controls.mouseButtons = {
      LEFT: flat ? MOUSE.PAN : MOUSE.ROTATE,
      MIDDLE: MOUSE.DOLLY,
      RIGHT: MOUSE.PAN
    }
    this.controls.touches = { ONE: flat ? TOUCH.PAN : TOUCH.ROTATE, TWO: TOUCH.DOLLY_PAN }
    this.turnsUntil = flat || this.calm ? 0 : performance.now() + TURN_MS
  }

  resize(width: number, height: number): void {
    this.width = width
    this.height = height
    this.camera.aspect = width / height
    this.camera.updateProjectionMatrix()
    this.scale = height / (2 * SLOPE)
  }

  zoom(by: number): void {
    this.takeOver()
    const { target } = this.controls
    this.camera.position
      .sub(target)
      .multiplyScalar(1 / by)
      .add(target)
  }

  /** How far away a rectangle with these half sides fills the view. */
  private distanceFor(x: number, y: number): number {
    return Math.max((y * 1.06 + 26) / SLOPE, (x * 1.06 + 26) / (SLOPE * this.camera.aspect))
  }

  /** Nearly everything in view, and all of `always`: a few dots far outside must not make the others small. */
  fit(at: Float32Array, always: readonly number[]): void {
    const n = at.length / 3
    const most = (value: (i: number) => number): number =>
      Math.max(
        Float32Array.from({ length: n }, (_, i) => value(i * 3)).sort()[Math.floor(0.97 * n)] ?? 0,
        ...always.map((node) => value(node * 3))
      )
    const ball = this.flat ? 0 : most((i) => Math.hypot(at[i], at[i + 1], at[i + 2]))
    const needed = this.flat
      ? this.distanceFor(
          most((i) => Math.abs(at[i])),
          most((i) => Math.abs(at[i + 1]))
        )
      : this.distanceFor(ball, ball)
    const distance = Math.max(needed, NEAREST_FIT)
    const way = this.camera.position.clone().sub(this.controls.target)
    if (this.flat || way.lengthSq() < 1) {
      way.set(0, 0, 1)
    }
    this.goal = null
    this.controls.target.set(0, 0, 0)
    this.camera.position.copy(way.setLength(distance))
    this.camera.up.set(0, 1, 0)
    this.camera.lookAt(0, 0, 0)
    this.controls.minDistance = 30
    this.controls.maxDistance = distance * 3
  }

  /** Sets out for these places; `keep` stays as far away as now. */
  goTo(places: Vector3[], keep = false): void {
    const box = new Box3().setFromPoints(places)
    const size = box.getSize(new Vector3()).multiplyScalar(0.5)
    this.takeOver()
    this.goal = {
      target: box.getCenter(new Vector3()),
      distance: keep
        ? this.camera.position.distanceTo(this.controls.target)
        : Math.max(420, this.distanceFor(size.x, size.y) + size.z)
    }
  }

  /** One step of the way there; false when it goes nowhere. */
  private travel(): boolean {
    const { goal, controls, camera } = this
    if (!goal) {
      return false
    }
    const way = camera.position.clone().sub(controls.target)
    const far = way.length()
    const speed = this.calm ? 1 : 0.16
    const left = controls.target.distanceTo(goal.target) + Math.abs(goal.distance - far)
    controls.target.lerp(goal.target, speed)
    camera.position.copy(controls.target).add(way.setLength(far + (goal.distance - far) * speed))
    if (left < 1) {
      this.goal = null
    }
    return true
  }

  /** The view for the next picture; true while it is still moving. */
  step(now: number): boolean {
    this.controls.autoRotate = now < this.turnsUntil && document.hasFocus()
    const travels = this.travel()
    const turned = this.controls.update()
    this.camera.updateMatrixWorld()
    return travels || turned || this.controls.autoRotate
  }

  /** Where a place is on screen, in CSS pixels; null when it is behind the camera. */
  onScreen(x: number, y: number, z: number): { x: number; y: number; perPixel: number } | null {
    const m = this.camera.matrixWorldInverse.elements
    const away = -(m[2] * x + m[6] * y + m[10] * z + m[14])
    if (away < 1) {
      return null
    }
    const perPixel = this.scale / away
    return {
      x: this.width / 2 + (m[0] * x + m[4] * y + m[8] * z + m[12]) * perPixel,
      y: this.height / 2 - (m[1] * x + m[5] * y + m[9] * z + m[13]) * perPixel,
      perPixel
    }
  }

  sees(spot: { x: number; y: number } | null): boolean {
    return (
      spot !== null &&
      spot.x > EDGE &&
      spot.y > EDGE &&
      spot.x < this.width - EDGE &&
      spot.y < this.height - EDGE
    )
  }

  depthOf(place: Vector3): number {
    return place.project(this.camera).z
  }

  /** The place under a point of the view, as deep as `depth`. */
  placeAt(x: number, y: number, depth: number): Vector3 {
    return new Vector3((2 * x) / this.width - 1, 1 - (2 * y) / this.height, depth).unproject(
      this.camera
    )
  }
}
