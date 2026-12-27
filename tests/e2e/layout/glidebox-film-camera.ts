// ast-grep-ignore: test-no-real-time-wait -- films the app frame by frame

// A camera for 60 pictures a second without a dropped frame. While it runs, the page's clock stands still and moves
// one frame at a time: timers, animation frames and CSS motion all wait for the picture before the next step.
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import type { Locator, Page } from '@stablyai/playwright-test'

export const FRAME = 1000 / 60

type Clock = { step: (ms: number) => Promise<void>; stop: () => void }

/** Takes over the page's clock. What waits on the main process still answers in real time. */
function takeClock(): void {
  const real = {
    now: performance.now.bind(performance),
    date: Date.now.bind(Date),
    frame: requestAnimationFrame.bind(window),
    noFrame: cancelAnimationFrame.bind(window),
    timeout: window.setTimeout.bind(window),
    noTimeout: window.clearTimeout.bind(window),
    interval: window.setInterval.bind(window),
    noInterval: window.clearInterval.bind(window)
  }
  type Timer = { due: number; every: number | null; run: () => void }
  const FIRST_ID = 1e9
  let ids = FIRST_ID
  let on = true
  let t = real.now()
  const dayOffset = real.date() - t
  const timers = new Map<number, Timer>()
  let frames = new Map<number, FrameRequestCallback>()
  const started = new Map<Animation, number>()
  const add = (run: unknown, ms: number, every: boolean, args: unknown[]): number => {
    const id = ++ids
    const wait = Math.max(1, ms)
    timers.set(id, {
      due: t + wait,
      every: every ? wait : null,
      run: () => typeof run === 'function' && run(...args)
    })
    return id
  }
  const drop = (id: number | undefined, otherwise: (id: number | undefined) => void): void => {
    if (id !== undefined && id >= FIRST_ID) {
      timers.delete(id)
    } else {
      otherwise(id)
    }
  }
  performance.now = () => (on ? t : real.now())
  Date.now = () => (on ? Math.round(t + dayOffset) : real.date())
  Object.assign(window, {
    requestAnimationFrame: (run: FrameRequestCallback) => {
      if (!on) {
        return real.frame(run)
      }
      frames.set(++ids, run)
      return ids
    },
    cancelAnimationFrame: (id: number) => (id >= FIRST_ID ? frames.delete(id) : real.noFrame(id)),
    // The shortest waits only let other work go first; they need no clock.
    setTimeout: (run: TimerHandler, ms = 0, ...args: unknown[]) =>
      on && ms > 4 ? add(run, ms, false, args) : real.timeout(run, ms, ...args),
    setInterval: (run: TimerHandler, ms = 0, ...args: unknown[]) =>
      on ? add(run, ms, true, args) : real.interval(run, ms, ...args),
    clearTimeout: (id?: number) => drop(id, real.noTimeout),
    clearInterval: (id?: number) => drop(id, real.noInterval)
  })
  const moveAnimations = (): void => {
    for (const animation of document.getAnimations()) {
      if (animation.timeline !== document.timeline || !animation.effect) {
        continue
      }
      let from = started.get(animation)
      if (from === undefined) {
        from = t
        started.set(animation, from)
        animation.pause()
      }
      const end = Number(animation.effect.getComputedTiming().endTime)
      if (t - from >= end) {
        started.delete(animation)
        animation.finish()
      } else {
        animation.currentTime = t - from
      }
    }
  }
  const painted = (): Promise<void> =>
    new Promise((done) => {
      const late = real.timeout(done, 60)
      real.frame(() =>
        real.frame(() => {
          real.noTimeout(late)
          done()
        })
      )
    })
  const clock: Clock = {
    step: async (ms) => {
      t += ms
      for (const [id, timer] of [...timers].sort(([, a], [, b]) => a.due - b.due)) {
        if (timer.due > t || !timers.has(id)) {
          continue
        }
        if (timer.every === null) {
          timers.delete(id)
        } else {
          timer.due = Math.max(timer.due + timer.every, t)
        }
        timer.run()
      }
      const due = frames
      frames = new Map()
      for (const run of due.values()) {
        run(t)
      }
      moveAnimations()
      await painted()
    },
    stop: () => {
      on = false
      for (const run of frames.values()) {
        real.frame(run)
      }
      for (const { run, due } of timers.values()) {
        real.timeout(run, Math.max(0, due - t))
      }
      for (const animation of started.keys()) {
        animation.play()
      }
    }
  }
  Object.assign(window, { __filmClock: clock })
}

const POINTER = `<svg width="22" height="30" viewBox="0 0 22 30"><path d="M2 2v21.5l5.2-4.9 3.4 8 4-1.7-3.4-7.8h7.2z" fill="#0b0b0b" stroke="#fff" stroke-width="1.7" stroke-linejoin="round"/></svg>`

/** Gathers speed, then a long glide out. */
const glide = (x: number): number =>
  x < 0.36 ? 0.5 * (x / 0.36) ** 2.4 : 1 - 0.5 * ((1 - x) / 0.64) ** 3.2

type Point = { x: number; y: number }

export class Camera {
  frames = 0
  private at: Point

  private constructor(
    private readonly page: Page,
    private readonly shoot: () => Promise<Buffer>,
    private readonly film: ReturnType<typeof spawn>,
    start: Point
  ) {
    this.at = start
  }

  static async film(
    page: Page,
    file: string,
    start: Point,
    scene: (camera: Camera) => Promise<void>
  ): Promise<void> {
    const cdp = await page.context().newCDPSession(page)
    const shoot = async (): Promise<Buffer> => {
      const { data } = await cdp.send('Page.captureScreenshot', {
        format: 'png',
        optimizeForSpeed: true
      })
      return Buffer.from(data, 'base64')
    }
    const input = ['-f', 'image2pipe', '-c:v', 'png', '-framerate', '60', '-i', '-']
    const master = ['-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '4', '-pix_fmt', 'yuv444p']
    const colour = ['-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv444p']
    const ffmpeg = spawn('ffmpeg', ['-v', 'error', '-y', ...input, ...colour, ...master, file], {
      stdio: ['pipe', 'inherit', 'inherit']
    })
    await page.evaluate((pointer) => {
      const arrow = document.createElement('div')
      arrow.id = 'film-pointer'
      arrow.style.cssText =
        'position:fixed;left:0;top:0;z-index:2147483647;pointer-events:none;filter:drop-shadow(0 1px 2px rgba(0,0,0,.45))'
      arrow.innerHTML = pointer
      document.body.append(arrow)
    }, POINTER)
    const camera = new Camera(page, shoot, ffmpeg, start)
    await camera.point(start)
    await page.waitForTimeout(400)
    await page.evaluate(takeClock)
    const began = Date.now()
    try {
      await scene(camera)
    } finally {
      ffmpeg.stdin!.end()
      await once(ffmpeg, 'close')
      await page.evaluate(() => Reflect.get(window, '__filmClock').stop())
      const each = Math.round((Date.now() - began) / Math.max(1, camera.frames))
      console.log(`[film] ${file}: ${(camera.frames / 60).toFixed(2)} s, ${each} ms a frame`)
    }
  }

  private async point({ x, y }: Point): Promise<void> {
    this.at = { x, y }
    await this.page.mouse.move(x, y)
    await this.page.evaluate(
      ([left, top]) => {
        document.getElementById('film-pointer')!.style.transform =
          `translate(${left - 2}px, ${top - 2}px)`
      },
      [x, y]
    )
  }

  private async frame(): Promise<void> {
    await this.page.evaluate((ms) => Reflect.get(window, '__filmClock').step(ms), FRAME)
    if (!this.film.stdin!.write(await this.shoot())) {
      await once(this.film.stdin!, 'drain')
    }
    this.frames++
  }

  /** Lets the app run for this long. */
  async hold(ms: number): Promise<void> {
    for (let i = Math.round(ms / FRAME); i > 0; i--) {
      await this.frame()
    }
  }

  /** Changes something a little with every picture; `part` goes from 0 to 1. */
  async sweep(ms: number, change: (part: number) => Promise<unknown>): Promise<void> {
    const steps = Math.round(ms / FRAME)
    for (let i = 1; i <= steps; i++) {
      await change(glide(i / steps))
      await this.frame()
    }
  }

  /** Runs until something is there, which takes fewer pictures than real time: the main process does not wait. */
  async until(done: () => Promise<boolean>, atMost = 2500): Promise<void> {
    for (let i = 0; i < atMost / FRAME; i++) {
      if (await done()) {
        return
      }
      await this.frame()
    }
    throw new Error('The scene waited for something that never came')
  }

  async move(to: Point, ms = 420): Promise<void> {
    const from = this.at
    const steps = Math.max(1, Math.round(ms / FRAME))
    for (let i = 1; i <= steps; i++) {
      const part = glide(i / steps)
      await this.point({ x: from.x + (to.x - from.x) * part, y: from.y + (to.y - from.y) * part })
      await this.frame()
    }
  }

  async drag(
    from: Point,
    stops: readonly (Point & { ms?: number; hold?: number })[]
  ): Promise<void> {
    await this.move(from)
    await this.page.mouse.down()
    await this.hold(50)
    for (const stop of stops) {
      await this.move(stop, stop.ms ?? 520)
      await this.hold(stop.hold ?? 0)
    }
    await this.page.mouse.up()
  }

  async click(target: Locator | Point, ms?: number): Promise<void> {
    await this.move('x' in target ? target : await middle(target), ms)
    await this.page.mouse.down()
    await this.hold(50)
    await this.page.mouse.up()
    await this.frame()
  }

  async press(keys: string): Promise<void> {
    await this.page.keyboard.press(keys)
    await this.frame()
  }

  async type(text: string, each = 45): Promise<void> {
    for (const letter of text) {
      await this.page.keyboard.type(letter)
      await this.hold(each)
    }
  }
}

export async function middle(target: Locator): Promise<Point> {
  const box = await target.boundingBox()
  if (!box) {
    throw new Error('Nothing there to point at')
  }
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}
