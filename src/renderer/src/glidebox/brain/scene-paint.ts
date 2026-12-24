// How the graph's dots and lines are painted.
import { BRAIN_COLORS } from './scene-types'
import { Color } from 'three'

/** Dots grow slower than the distances between them, so a graph is neither dust from afar nor blobs up close. */
export const GROWTH = 0.62

export const POINT_VERTEX = `
attribute float kind; attribute float size; attribute float shown; attribute float glow; attribute float strength;
uniform float scale; uniform float ratio; uniform float dots; uniform vec3 kinds[4]; uniform vec3 back;
uniform vec3 idle; uniform float near; uniform float depth;
varying vec3 color; varying vec3 lit; varying float pulse; varying float pixels;
void main() {
  vec4 seen = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * seen;
  // What is in the light stands in front of what is dimmed, and what was used in front of what was not.
  gl_Position.z = mix(gl_Position.z, -gl_Position.w, 0.4 * step(0.5, shown) + 0.2 * step(0.5, strength));
  pixels = ratio * max(1.3, dots * size * pow(scale / -seen.z, ${GROWTH})) * (1.0 + 2.6 * step(0.001, glow));
  gl_PointSize = pixels * 2.0 + 2.0;
  float away = clamp((-seen.z - near) / depth, 0.0, 1.0);
  lit = kinds[int(kind + 0.5)];
  // Mixed with the background instead of see-through, so no line shows inside a dot.
  color = mix(back, mix(idle, lit, max(strength, glow)), shown * mix(1.0, 0.3, away));
  pulse = glow;
}`

export const POINT_FRAGMENT = `
uniform float ball;
varying vec3 color; varying vec3 lit; varying float pulse; varying float pixels;
void main() {
  float grown = 1.0 + 2.6 * step(0.001, pulse);
  vec2 at = (gl_PointCoord * 2.0 - 1.0) * grown * (pixels + 1.0) / pixels;
  float far = length(at);
  float soft = grown / pixels;
  float body = 1.0 - smoothstep(1.0 - soft, 1.0 + soft, far);
  float ring = pulse * (1.0 - smoothstep(0.0, 0.14 + soft, abs(far - 1.0 - 2.2 * (1.0 - pulse))));
  float a = max(body, 0.8 * ring);
  if (a < 0.02) discard;
  float light = ball * (0.3 * dot(at, vec2(-0.5, -0.7)) - 0.16 * far * far);
  gl_FragColor = vec4(mix(lit, color * (1.0 + light), step(ring * 0.8, body)), a);
}`

export const LINE_VERTEX = `
attribute float shown; uniform float near; uniform float depth; varying float alpha; varying float bold;
void main() {
  vec4 seen = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * seen;
  bold = smoothstep(0.75, 1.0, shown);
  alpha = shown * mix(1.0, 0.25, clamp((-seen.z - near) / depth, 0.0, 1.0));
}`
// One grey for all: thousands of lines over each other stay grey instead of adding up to white.
export const LINE_FRAGMENT = `
uniform vec3 line; uniform vec3 text; varying float alpha; varying float bold;
void main() { gl_FragColor = vec4(mix(line, text, bold * 0.75), alpha); }`

/** Any CSS colour, as the numbers the shaders need. */
export function readColor(host: HTMLElement, value: string): Color {
  const probe = document.createElement('span')
  probe.style.color = value
  host.append(probe)
  const computed = getComputedStyle(probe).color
  probe.remove()
  const context = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
  if (!context) {
    return new Color(0.5, 0.5, 0.5)
  }
  context.fillStyle = computed
  context.fillRect(0, 0, 1, 1)
  const [r, g, b] = context.getImageData(0, 0, 1, 1).data
  return new Color(r / 255, g / 255, b / 255)
}

export type SceneColors = Record<'back' | 'text' | 'line' | 'idle', Color> & { kinds: Color[] }

export function readColors(host: HTMLElement): SceneColors {
  const [back, text] = [readColor(host, 'var(--f-bg)'), readColor(host, 'var(--f-text)')]
  return {
    back,
    text,
    line: back.clone().lerp(text, 0.34),
    idle: back.clone().lerp(text, 0.27),
    kinds: BRAIN_COLORS.map((color) => readColor(host, color))
  }
}

export const fontOf = (host: HTMLElement): string => `11.5px ${getComputedStyle(host).fontFamily}`
