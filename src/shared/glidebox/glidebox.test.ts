import { describe, expect, it } from 'vitest'
import type { TabGroupLayoutNode } from '../workspace-layout/tab-groups/tab-types'
import { buildGlideboxCss, parseGlideboxConfig } from './glidebox-config'
import { dividerBeside, evenRatios, neighborSplit } from './split-layout'

const leaf = (groupId: string): TabGroupLayoutNode => ({ type: 'leaf', groupId })
// a | (b over c) | d, uneven on purpose
const layout: TabGroupLayoutNode = {
  type: 'split',
  direction: 'horizontal',
  ratio: 0.3,
  first: leaf('a'),
  second: {
    type: 'split',
    direction: 'horizontal',
    ratio: 0.6,
    first: {
      type: 'split',
      direction: 'vertical',
      ratio: 0.7,
      first: leaf('b'),
      second: leaf('c')
    },
    second: leaf('d')
  }
}

describe('split layout', () => {
  it('finds the neighbour with the longest shared edge, across nested splits', () => {
    expect(neighborSplit(layout, 'a', 'right')).toBe('b')
    expect(neighborSplit(layout, 'd', 'left')).toBe('b')
    expect(neighborSplit(layout, 'c', 'up')).toBe('b')
    expect(neighborSplit(layout, 'c', 'left')).toBe('a')
    expect(neighborSplit(layout, 'a', 'left')).toBeNull()
    expect(neighborSplit(layout, 'a', 'up')).toBeNull()
  })

  it('moves the closest divider on the right axis', () => {
    expect(dividerBeside(layout, 'b', 'down')).toEqual({ path: 'second.first', ratio: 0.7 })
    expect(dividerBeside(layout, 'b', 'right')).toEqual({ path: 'second', ratio: 0.6 })
    expect(dividerBeside(layout, 'a', 'right')).toEqual({ path: '', ratio: 0.3 })
    expect(dividerBeside(layout, 'a', 'down')).toBeNull()
  })

  it('evens out three columns and the stacked pair', () => {
    expect(evenRatios(layout)).toEqual([
      { path: '', ratio: 1 / 3 },
      { path: 'second', ratio: 0.5 },
      { path: 'second.first', ratio: 0.5 }
    ])
  })
})

describe('settings file', () => {
  it('keeps good values, clamps numbers and names what it ignored', () => {
    const { config, problems } = parseGlideboxConfig({
      'splits.gap': 900,
      'tabBar.side': 'diagonal',
      'splits.dividerColor': 'red;} body{display:none',
      'colors.dark': { '--background': '#101010', background: 'red' },
      orca: { terminalFontSize: 15, telemetry: true },
      nope: 1
    })
    expect(config.options).toEqual({ 'splits.gap': 64 })
    expect(config.colors['colors.dark']).toEqual({ '--background': '#101010' })
    expect(config.orca).toEqual({ terminalFontSize: 15 })
    expect(problems).toHaveLength(5)
    const css = buildGlideboxCss(config)
    expect(css).toContain('--gb-gap:64px!important')
    expect(css).toContain(':root.dark{--background:#101010!important}')
    expect(css).not.toContain('display:none')
  })

  it('writes no CSS for an empty file, so stock Orca styles stay', () => {
    expect(buildGlideboxCss(parseGlideboxConfig({}).config).trim()).toBe('')
  })
})
