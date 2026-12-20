import { useCallback, useLayoutEffect, useState } from 'react'
import type { RefObject } from 'react'

export type PopoverPosition =
  | { mode: 'sheet' }
  | { mode: 'anchored'; left: number; top?: number; bottom?: number; width: number }

interface PopoverOptions {
  /** Фиксированная ширина панели или ширина триггера. */
  width: number | 'trigger'
  /** Ожидаемая высота панели для выбора направления раскрытия. */
  estimatedHeight: number
  minWidth?: number
}

/**
 * Позиционирование всплывающей панели: на десктопе - у триггера
 * (с переворотом вверх и поджатием к краям экрана), на узких экранах - шторка снизу.
 */
export function usePopoverPosition(
  triggerRef: RefObject<HTMLButtonElement | null>,
  open: boolean,
  options: PopoverOptions,
) {
  const { width, estimatedHeight, minWidth = 180 } = options
  const [position, setPosition] = useState<PopoverPosition | null>(null)

  const place = useCallback(() => {
    const trigger = triggerRef.current
    if (!trigger) return
    const vw = window.innerWidth
    const vh = window.innerHeight
    if (vw <= 560) {
      setPosition({ mode: 'sheet' })
      return
    }
    const rect = trigger.getBoundingClientRect()
    const panelWidth =
      width === 'trigger' ? Math.min(Math.max(rect.width, minWidth), vw - 16) : width
    let left = rect.left
    if (left + panelWidth > vw - 8) left = vw - panelWidth - 8
    if (left < 8) left = 8
    const belowSpace = vh - rect.bottom - 8
    const aboveSpace = rect.top - 8
    if (belowSpace < estimatedHeight && aboveSpace > belowSpace) {
      setPosition({ mode: 'anchored', left, bottom: vh - rect.top + 8, width: panelWidth })
    } else {
      setPosition({ mode: 'anchored', left, top: rect.bottom + 8, width: panelWidth })
    }
  }, [triggerRef, width, estimatedHeight, minWidth])

  useLayoutEffect(() => {
    if (!open) {
      setPosition(null)
      return
    }
    place()
    window.addEventListener('resize', place)
    window.addEventListener('scroll', place, true)
    return () => {
      window.removeEventListener('resize', place)
      window.removeEventListener('scroll', place, true)
    }
  }, [open, place])

  return position
}