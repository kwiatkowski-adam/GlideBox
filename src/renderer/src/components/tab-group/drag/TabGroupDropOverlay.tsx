import { useState } from 'react'
import { createPortal } from 'react-dom'
import { useTranslate } from '@/i18n/use-translate'
import type { Box } from '@/glidebox/split-motion'
import type { HoveredTabDropTarget } from './tab-drag-hover-preview'

// getBoundingClientRect's values do not spread.
const placeAt = ({ left, top, width, height }: Box): Box => ({ left, top, width, height })

/** The box that glides to wherever the dragged tab would land. glidebox.css holds its motion. */
export default function TabGroupDropOverlay({
  target
}: {
  target: HoveredTabDropTarget | null
}): React.JSX.Element | null {
  const t = useTranslate()
  // The last box stays while it fades out. A new key lets the next one appear in place instead of gliding in from there.
  const [shown, setShown] = useState({ target, isVisible: target !== null, key: 0 })
  if (target ? target !== shown.target || !shown.isVisible : shown.isVisible) {
    setShown({
      target: target ?? shown.target,
      isVisible: target !== null,
      key: target && !shown.isVisible ? shown.key + 1 : shown.key
    })
  }
  if (!shown.target) {
    return null
  }
  const { highlight, moves, zone } = shown.target
  const visible = shown.isVisible ? '' : undefined
  return createPortal(
    <div key={shown.key} aria-hidden="true">
      {[...(moves ?? [])].map(([groupId, box]) =>
        box ? (
          <div
            key={groupId}
            data-visible={visible}
            data-previewed-split={groupId}
            style={placeAt(box)}
          />
        ) : null
      )}
      <div data-visible={visible} className="tab-drop-overlay" style={placeAt(highlight)}>
        {zone === 'center' ? null : (
          <span className="tab-drop-overlay__label pointer-events-none absolute bottom-2 left-2 rounded-sm px-1.5 py-0.5 font-medium">
            {t('auto.components.tab.group.TabGroupDropOverlay.paneColumnLabel', 'New split')}
          </span>
        )}
      </div>
    </div>,
    document.body
  )
}
