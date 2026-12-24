import { useEffect, useState } from 'react'
import { Pause, Play } from 'lucide-react'
import type { BrainUse } from '../../../../shared/glidebox/brain/brain-types'
import { useTab } from './brain-actions'
import { agentName, Tool, useTitles, VERBS, When } from './BrainParts'

export type Replay = { at: number; playing: boolean; go: (at: number) => void; toggle: () => void }

const STEP_MS = 1300

/** Starts at the newest step and follows new ones; playing goes through all of them. */
export function useReplay(uses: readonly BrainUse[]): Replay {
  const last = uses.length - 1
  // Null follows the newest.
  const [picked, setPicked] = useState<number | null>(null)
  const [playing, setPlaying] = useState(false)
  const at = Math.min(picked ?? last, last)
  const { live } = useTab()
  useEffect(() => {
    if (!playing || !live) {
      return
    }
    const timer = setTimeout(() => {
      if (at >= last) {
        setPlaying(false)
        setPicked(null)
      } else {
        setPicked(at + 1)
      }
    }, STEP_MS)
    return () => clearTimeout(timer)
  }, [playing, live, at, last])
  return {
    at,
    playing,
    go: (to) => {
      setPlaying(false)
      setPicked(to >= last ? null : to)
    },
    toggle: () => {
      if (!playing && at >= last) {
        setPicked(0)
      }
      setPlaying(!playing)
    }
  }
}

export function ReplayBar({
  uses,
  replay
}: {
  uses: readonly BrainUse[]
  replay: Replay
}): React.JSX.Element | null {
  const title = useTitles()
  const step = uses[replay.at]
  if (!step) {
    return null
  }
  const what = step.query ? `“${step.query}”` : step.refs.map(title).slice(0, 3).join(', ')
  return (
    <div className="gbb-replay">
      <Tool
        label={replay.playing ? 'Pause' : 'Play from here'}
        disabled={uses.length < 2}
        onClick={replay.toggle}
      >
        {replay.playing ? <Pause /> : <Play />}
      </Tool>
      <input
        type="range"
        aria-label="Step"
        aria-valuetext={`${VERBS[step.action]} ${what}`}
        min={0}
        max={Math.max(1, uses.length - 1)}
        value={replay.at}
        disabled={uses.length < 2}
        onChange={(event) => replay.go(Number(event.target.value))}
      />
      <span className="gbb-replay-text" dir="auto">
        {agentName(step.agent)}: {VERBS[step.action].toLowerCase()} {what || 'nothing'}
      </span>
      <small>
        <When at={step.at} />
      </small>
    </div>
  )
}
