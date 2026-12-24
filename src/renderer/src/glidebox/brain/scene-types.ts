// What the graph is told to draw.

export type SceneNode = {
  ref: string
  label: string
}

/** What the layout depends on; a new one starts it again. */
export type SceneData = {
  nodes: SceneNode[]
  /** Pairs of numbers of nodes. */
  links: Int32Array
}

/** How the same graph is drawn; changing it moves nothing. One number for each node in every list. */
export type SceneLook = {
  sizes: Float32Array
  /** 0 neutral, 1 to 3 the colours of `BRAIN_COLORS`. */
  colors: Float32Array
  /** 0 to 1: how much of its colour it gets. */
  strengths: Float32Array
  /** 0 to 1 for all lines. */
  lines: number
  /** Factor for all dots. */
  dots: number
  /** 0 to 1: how early names appear when coming closer. */
  names: number
  /** This many of the biggest have a name from any distance. */
  named: number
}

/** Neutral first. The other three stay apart for colour-blind people too, on both backgrounds. */
export const BRAIN_COLORS = ['note', 'skill', 'memory', 'doc'].map((kind) => `var(--b-${kind})`)
