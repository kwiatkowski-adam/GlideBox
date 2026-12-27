import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { ShortcutKeyCombo } from '@/components/ui/ShortcutKeyCombo'
import { addAppKeyListener, removeAppKeyListener } from '@/lib/keyboard/app-keyboard-router'
import { getShortcutPlatform } from '@/lib/keyboard/shortcut-platform'
import { glideboxSetting } from './glidebox-store'
import { hintTargetOf, shortcutHintsFor, type ShortcutHint } from './shortcut-hints'

type Card = { hints: ShortcutHint[]; style: React.CSSProperties }

const GAP = 6
const plain = (text: string): string => text.replace(/[\s+]/g, '')

/** Orca's shortcuts already fit the system, except that only a Mac writes Shift as a sign. */
const keyName = (key: string): string =>
  key === '⇧' && getShortcutPlatform() !== 'darwin' ? 'Shift' : key

/** Beside the button and its own tooltip, on the side with more room. */
function cardFor(element: HTMLElement): Card | null {
  const tooltip = document.querySelector('[data-slot="tooltip-content"]')
  const said = plain(tooltip?.textContent ?? '')
  const hints = shortcutHintsFor(element).filter(
    ({ combos }) => !combos.every(({ keys }) => said.includes(plain(keys.join(''))))
  )
  if (hints.length === 0) {
    return null
  }
  const own = element.getBoundingClientRect()
  const boxes = tooltip ? [own, tooltip.getBoundingClientRect()] : [own]
  return {
    hints,
    style: {
      ...(own.top < window.innerHeight / 2
        ? { top: Math.max(...boxes.map(({ bottom }) => bottom)) + GAP }
        : { bottom: window.innerHeight - Math.min(...boxes.map(({ top }) => top)) + GAP }),
      ...(own.left < window.innerWidth / 2
        ? { left: Math.max(own.left, GAP) }
        : { right: Math.max(window.innerWidth - own.right, GAP) })
    }
  }
}

/** Shows what the keyboard would do instead, once the pointer rests on a button or tab. */
export function ShortcutHintHost(): React.JSX.Element | null {
  const [card, setCard] = useState<Card | null>(null)
  useEffect(() => {
    let over: HTMLElement | null = null
    let title: string | null = null
    let timer: ReturnType<typeof setTimeout> | undefined

    const hide = (): void => {
      clearTimeout(timer)
      setCard(null)
    }
    const leave = (): void => {
      hide()
      if (over && title !== null) {
        over.title = title
      }
      over = null
      title = null
    }
    const onOver = (event: PointerEvent): void => {
      const next = hintTargetOf(event.target)
      if (next === over) {
        return
      }
      leave()
      if (!next || event.pointerType !== 'mouse' || event.buttons !== 0) {
        return
      }
      if (!glideboxSetting<boolean>('hints.show') || shortcutHintsFor(next).length === 0) {
        return
      }
      over = next
      // The system would draw this one on top of the card.
      title = next.getAttribute('title')
      next.removeAttribute('title')
      timer = setTimeout(
        () => {
          if (next.isConnected && next.getAttribute('aria-expanded') !== 'true') {
            setCard(cardFor(next))
          }
        },
        glideboxSetting<number>('hints.delay') * 1000
      )
    }
    const onOut = (event: PointerEvent): void => {
      if (over && !(event.relatedTarget instanceof Node && over.contains(event.relatedTarget))) {
        leave()
      }
    }
    // A press keeps `over`, so nothing comes back until the pointer has left the button.
    const onKey = (event: KeyboardEvent): void => {
      if (!['Meta', 'Control', 'Alt', 'Shift'].includes(event.key)) {
        hide()
      }
    }
    const options = { capture: true, passive: true }
    document.addEventListener('pointerover', onOver, options)
    document.addEventListener('pointerout', onOut, options)
    document.addEventListener('pointerdown', hide, options)
    document.addEventListener('wheel', hide, options)
    window.addEventListener('blur', hide)
    addAppKeyListener('keydown', onKey)
    return () => {
      leave()
      document.removeEventListener('pointerover', onOver, options)
      document.removeEventListener('pointerout', onOut, options)
      document.removeEventListener('pointerdown', hide, options)
      document.removeEventListener('wheel', hide, options)
      window.removeEventListener('blur', hide)
      removeAppKeyListener('keydown', onKey)
    }
  }, [])

  return card
    ? createPortal(
        <div
          role="tooltip"
          data-shortcut-hints=""
          style={card.style}
          className="pointer-events-none fixed z-[90] grid max-w-80 gap-1.5 rounded-md border border-border bg-popover p-2 text-xs text-popover-foreground shadow-floating motion-safe:animate-in motion-safe:fade-in-0"
        >
          {card.hints.map(({ label, combos }) => (
            <div key={label} className="flex items-center justify-between gap-4">
              <span>{label}</span>
              <span className="flex shrink-0 gap-2">
                {combos.map(({ keys, doubleTap }) => (
                  <ShortcutKeyCombo
                    key={keys.join(' ')}
                    keys={keys}
                    doubleTap={doubleTap}
                    renderKey={keyName}
                    size="compact"
                  />
                ))}
              </span>
            </div>
          ))}
        </div>,
        document.body
      )
    : null
}
