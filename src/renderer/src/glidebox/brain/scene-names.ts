import type { SceneCamera } from './scene-camera'
import type { SceneDots } from './scene-dots'
import { GROWTH, type SceneColors } from './scene-paint'

/** A dot on the screen, in CSS pixels. */
export type Spot = { x: number; y: number; r: number }

type Style = { font: string; colors: SceneColors; widths: Map<string, number> }

/** Where a dot is on screen; null when it is behind the camera. */
export function spotOf(view: SceneCamera, dots: SceneDots, node: number): Spot | null {
  const { positions, sizes, look } = dots
  const at = node * 3
  const spot = view.onScreen(positions[at], positions[at + 1], positions[at + 2])
  const size = (look?.dots ?? 1) * sizes[node]
  return spot && { x: spot.x, y: spot.y, r: Math.max(1.3, size * spot.perPixel ** GROWTH) }
}

/** Writes names under dots, on an empty page, and leaves out those that would cover another. */
function nameWriter(
  context: CanvasRenderingContext2D,
  { width, height }: SceneCamera,
  { font, colors: { back, text }, widths }: Style,
  /** Big dots a name must not lie across. */
  blocks: readonly Spot[]
): {
  write: (label: string, spot: Spot, alpha: number, force: boolean) => void
  ring: (spot: Spot) => void
  count: () => number
} {
  context.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0)
  context.clearRect(0, 0, width, height)
  context.font = font
  context.textAlign = 'center'
  context.lineJoin = 'round'
  const ink = `#${text.getHexString('')}`
  const halo = `#${back.getHexString('')}`
  context.fillStyle = ink
  const taken: { left: number; right: number; top: number; bottom: number }[] = []
  return {
    count: () => taken.length,
    ring: ({ x, y, r }) => {
      context.globalAlpha = 1
      context.lineWidth = 1.5
      context.strokeStyle = ink
      context.beginPath()
      context.arc(x, y, r + 4, 0, 2 * Math.PI)
      context.stroke()
    },
    write: (label, spot, alpha, force) => {
      const name = label.length > 38 && !force ? `${label.slice(0, 36)}…` : label
      const wide = widths.get(name) ?? context.measureText(name).width
      widths.set(name, wide)
      const y = spot.y + spot.r + 14
      const box = {
        left: spot.x - wide / 2 - 4,
        right: spot.x + wide / 2 + 4,
        top: y - 11,
        bottom: y + 4
      }
      const out = box.right < 0 || box.left > width || box.bottom < 0 || box.top > height
      const hit = taken.some(
        (other) =>
          box.left < other.right &&
          box.right > other.left &&
          box.top < other.bottom &&
          box.bottom > other.top
      )
      const across = blocks.some(
        ({ x, y: middle, r }) =>
          r > spot.r * 1.15 &&
          Math.hypot(
            x - Math.max(box.left + 4, Math.min(x, box.right - 4)),
            middle - Math.max(box.top, Math.min(middle, box.bottom))
          ) < r
      )
      if (out || ((hit || across) && !force)) {
        return
      }
      taken.push(box)
      context.globalAlpha = alpha
      context.lineWidth = 3.5
      context.strokeStyle = halo
      context.strokeText(name, spot.x, y)
      context.fillText(name, spot.x, y)
    }
  }
}

/** Which dots have a name now. */
export function drawNames(
  context: CanvasRenderingContext2D,
  view: SceneCamera,
  dots: SceneDots,
  chosen: number,
  style: Style
): void {
  const { look, shown, glow, order, steps, lit, hovered, data } = dots
  const blocks = order.slice(0, 60).flatMap((node) => spotOf(view, dots, node) ?? [])
  const names = nameWriter(context, view, style, blocks)
  const write = (node: number, alpha: number, force = false): void => {
    const spot = node < 0 ? null : spotOf(view, dots, node)
    if (spot) {
      names.write(data.nodes[node].label, spot, alpha, force)
    }
  }
  const ring = chosen < 0 ? null : spotOf(view, dots, chosen)
  if (ring) {
    names.ring(ring)
  }
  write(chosen, 1, true)
  if (hovered !== chosen) {
    write(hovered, 1, true)
  }
  for (const node of lit.keys()) {
    write(node, Math.min(1, glow[node] * 3))
  }
  // The last stops of an agent's way have names from any distance, and so do the biggest dots.
  const known = new Set([chosen, hovered, ...lit.keys()])
  const sure = new Set([...steps.slice(-5).toReversed(), ...order.slice(0, look?.named ?? 0)])
  for (const node of sure) {
    if (!known.has(node) && shown[node] > 0.3) {
      write(node, 0.85 * shown[node])
    }
  }
  // The other names come with size: hubs first, the rest while coming closer.
  const from = 12.5 - 14 * (look?.names ?? 0.5)
  for (const node of order.slice(0, 1500)) {
    if (names.count() > 110) {
      break
    }
    const spot = known.has(node) || sure.has(node) ? null : spotOf(view, dots, node)
    if (spot && spot.r > from && shown[node] > 0.3) {
      const alpha = Math.min(0.85, 0.5 + (spot.r - from) / 6) * shown[node]
      names.write(data.nodes[node].label, spot, alpha, false)
    }
  }
}
