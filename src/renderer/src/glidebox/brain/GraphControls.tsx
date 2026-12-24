import { getShortcutPlatform } from '@/lib/keyboard/shortcut-platform'
import { useEffect, useState } from 'react'
import type { BrainItemKind } from '../../../../shared/glidebox/brain/brain-types'
import { useTab } from './brain-actions'
import { GRAPH_START, patchBrainTab, type BrainTabState } from './brain-state'
import { Choices, GRAPH_KINDS, KIND_NAMES } from './BrainParts'

type GraphOptions = BrainTabState['graph']

export function useGraphOptions(): [GraphOptions, (changes: Partial<GraphOptions>) => void] {
  const { tabId, state } = useTab()
  return [state.graph, (changes) => patchBrainTab(tabId, { graph: { ...state.graph, ...changes } })]
}

/** Says what the colours mean; a click on a kind hides it. */
export function Legend({ names }: { names: readonly string[] | null }): React.JSX.Element {
  const [{ hidden }, change] = useGraphOptions()
  const toggle = (kind: BrainItemKind): void =>
    change({
      hidden: hidden.includes(kind) ? hidden.filter((other) => other !== kind) : [...hidden, kind]
    })
  if (names) {
    return (
      <ul className="gbb-kinds">
        {names.map((name, i) => (
          <li key={name}>
            <i data-kind={(['doc', 'skill', 'memory'] as const)[i]} aria-hidden />
            <span dir="auto">{name}</span>
          </li>
        ))}
        <li>
          <i data-kind="note" aria-hidden />
          Others
        </li>
      </ul>
    )
  }
  return (
    <div className="gbb-kinds" role="group" aria-label="Kinds to show">
      {GRAPH_KINDS.map((kind) => (
        <button
          key={kind}
          type="button"
          aria-pressed={!hidden.includes(kind)}
          title={hidden.includes(kind) ? 'Show' : 'Hide'}
          onClick={() => toggle(kind)}
        >
          <i data-kind={kind} aria-hidden />
          {KIND_NAMES[kind]}
        </button>
      ))}
    </div>
  )
}

type SliderKey = 'names' | 'dots' | 'center' | 'repel' | 'distance'
const SLIDERS: readonly { title: string; sliders: readonly (readonly [SliderKey, string])[] }[] = [
  {
    title: 'Display',
    sliders: [
      ['names', 'Names'],
      ['dots', 'Dot size']
    ]
  },
  {
    title: 'Forces',
    sliders: [
      ['center', 'Pull to the middle'],
      ['repel', 'Push apart'],
      ['distance', 'Link length']
    ]
  }
]

export function GraphPanel(): React.JSX.Element {
  const [options, change] = useGraphOptions()
  return (
    <div className="gbb-panel" role="group" aria-label="Graph settings">
      <fieldset>
        <legend>Colour by</legend>
        <Choices
          label="Colour by"
          options={[
            ['kind', 'Kind'],
            ['topic', 'Topic'],
            ['project', 'Project']
          ]}
          value={options.color}
          onChange={(color) => change({ color })}
        />
      </fieldset>
      <label className="gbb-check">
        <input
          type="checkbox"
          checked={options.unlinked}
          onChange={(event) => change({ unlinked: event.target.checked })}
        />
        Show notes and skills without links
      </label>
      {SLIDERS.map(({ title, sliders }) => (
        <fieldset key={title}>
          <legend>{title}</legend>
          {sliders.map(([key, name]) => (
            <Slider
              key={key}
              name={name}
              value={options[key]}
              onChange={(value) => change({ [key]: value })}
            />
          ))}
        </fieldset>
      ))}
      {options.flat ? null : (
        <p className="gbb-quiet">
          Hold {getShortcutPlatform() === 'darwin' ? '⌥' : 'Alt'} and drag to pull a dot.
        </p>
      )}
      <button
        type="button"
        className="gbb-do"
        onClick={() => {
          const { names, dots, center, repel, distance, unlinked, color } = GRAPH_START
          change({ names, dots, center, repel, distance, unlinked, color })
        }}
      >
        Reset
      </button>
    </div>
  )
}

function Slider({
  name,
  value,
  onChange
}: {
  name: string
  value: number
  onChange: (value: number) => void
}): React.JSX.Element {
  // The thumb moves at once; what follows from it need not run for every pixel.
  const [now, setNow] = useState(value)
  useEffect(() => setNow(value), [value])
  useEffect(() => {
    if (now === value) {
      return
    }
    const timer = setTimeout(() => onChange(now), 60)
    return () => clearTimeout(timer)
  }, [now, value, onChange])
  return (
    <label>
      {name}
      <input
        type="range"
        min={0}
        max={1}
        step={0.02}
        value={now}
        onChange={(event) => setNow(Number(event.target.value))}
      />
    </label>
  )
}
