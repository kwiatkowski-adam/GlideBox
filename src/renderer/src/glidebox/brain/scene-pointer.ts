const STILL = 5

/** Tells a click, a pull on a dot and a mere move apart. Answers with how to stop listening. */
export function listenToPointer(
  host: HTMLElement,
  canvas: HTMLCanvasElement,
  on: {
    /** True when there is a dot to pull. */
    grab: (event: PointerEvent) => boolean
    pull: (event: PointerEvent) => void
    letGo: () => void
    /** Null once the pointer is gone. */
    hover: (event: PointerEvent | null) => void
    click: (event: PointerEvent) => void
  }
): () => void {
  let pressed: { x: number; y: number; holds: boolean; moved: boolean } | null = null
  const down = (event: PointerEvent): void => {
    const holds = event.target === canvas && on.grab(event)
    pressed = { x: event.clientX, y: event.clientY, holds, moved: false }
    if (holds) {
      canvas.setPointerCapture(event.pointerId)
    }
  }
  const move = (event: PointerEvent): void => {
    if (pressed) {
      pressed.moved ||= Math.hypot(event.clientX - pressed.x, event.clientY - pressed.y) >= STILL
      if (pressed.holds && pressed.moved) {
        on.pull(event)
      }
    } else if (event.buttons === 0) {
      on.hover(event)
    }
  }
  const end = (event: PointerEvent): void => {
    const clicked = pressed && !pressed.moved && event.type === 'pointerup' && event.button === 0
    pressed = null
    on.letGo()
    if (event.type === 'pointerup' && event.pointerType === 'mouse') {
      on.hover(event)
    }
    if (clicked) {
      on.click(event)
    }
  }
  const leave = (): void => {
    if (!pressed?.holds) {
      on.hover(null)
    }
  }
  // Before the controls of the camera hear of it.
  host.addEventListener('pointerdown', down, { capture: true })
  canvas.addEventListener('pointermove', move)
  canvas.addEventListener('pointerup', end)
  canvas.addEventListener('pointercancel', end)
  canvas.addEventListener('pointerleave', leave)
  return () => host.removeEventListener('pointerdown', down, { capture: true })
}
