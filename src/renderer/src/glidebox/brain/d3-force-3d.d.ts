// The package has no types of its own; this is the part the Brain's layout uses.
declare module 'd3-force-3d' {
  export type Point = {
    index?: number
    x?: number
    y?: number
    z?: number
    vx?: number
    vy?: number
    vz?: number
    /** Held here while set. */
    fx?: number | null
    fy?: number | null
    fz?: number | null
  }
  export type Force<P extends Point> = { (alpha: number): void; initialize?: (points: P[]) => void }
  type Setting<P, T> = (value: number | ((point: P, index: number) => number)) => T
  type Pull<P extends Point> = Force<P> & { strength: Setting<P, Pull<P>> }
  type Push<P extends Point> = Force<P> & {
    strength: Setting<P, Push<P>>
    distanceMax: (value: number) => Push<P>
    theta: (value: number) => Push<P>
  }
  type Links<P extends Point> = Force<P> & { distance: (value: number) => Links<P> }
  type Simulation<P extends Point> = {
    force: (name: string, force: Force<P> | null) => Simulation<P>
    alpha: { (): number; (value: number): Simulation<P> }
    alphaTarget: (value: number) => Simulation<P>
    alphaMin: () => number
    alphaDecay: (value: number) => Simulation<P>
    stop: () => Simulation<P>
    tick: () => Simulation<P>
  }
  export function forceSimulation<P extends Point>(points: P[], dimensions?: 2 | 3): Simulation<P>
  export function forceLink<P extends Point>(links: { source: number; target: number }[]): Links<P>
  export function forceCollide<P extends Point>(
    radius: (point: P, index: number) => number
  ): Force<P>
  export function forceManyBody<P extends Point>(): Push<P>
  export function forceX<P extends Point>(x?: number | ((point: P) => number)): Pull<P>
  export function forceY<P extends Point>(y?: number | ((point: P) => number)): Pull<P>
  export function forceZ<P extends Point>(z?: number | ((point: P) => number)): Pull<P>
}
