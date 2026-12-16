import { GLIDEBOX_OPTION_BY_KEY } from '../../../../shared/glidebox/glidebox-options'
import { saveSetting } from './file-browser-commands'

/** A line to drag for one size setting. The size follows the mouse at once and is saved on release. */
export function DragLine({
  option: key,
  label,
  horizontal = false,
  measure
}: {
  option: string
  label: string
  horizontal?: boolean
  /** The size the mouse now asks for, in the setting's own unit. */
  measure: (at: PointerEvent, line: HTMLElement) => number
}): React.JSX.Element {
  return (
    <div
      role="separator"
      aria-label={label}
      aria-orientation={horizontal ? 'horizontal' : 'vertical'}
      title={`${label}. Double click for the default.`}
      className="gbf-drag-line"
      onDoubleClick={() => saveSetting({ [key]: null })}
      onPointerDown={(event) => {
        const option = GLIDEBOX_OPTION_BY_KEY.get(key)
        const line = event.currentTarget
        const browser = line.closest<HTMLElement>('.gbf')
        if (event.button !== 0 || option?.kind !== 'number' || !option.css || !browser) {
          return
        }
        const { css, min, max, unit } = option
        let size: number | null = null
        const move = (at: PointerEvent): void => {
          size = Math.round(Math.min(max, Math.max(min, measure(at, line))))
          browser.style.setProperty(css, `${size}${unit}`)
        }
        line.setPointerCapture(event.pointerId)
        line.addEventListener('pointermove', move)
        line.addEventListener(
          'lostpointercapture',
          () => {
            line.removeEventListener('pointermove', move)
            if (size !== null) {
              saveSetting({ [key]: size })
              // By now the saved value says the same.
              setTimeout(() => browser.style.removeProperty(css), 300)
            }
          },
          { once: true }
        )
      }}
    />
  )
}
