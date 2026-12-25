import { useState, type PointerEvent as ReactPointerEvent } from "react"

import { moveItem } from "@/lib/playlists/edits"

/** Distance from the window's edges, in pixels, where dragging scrolls. */
const SCROLL_EDGE = 120

interface Drag {
  from: number
  to: number
  rowHeight: number
}

/**
 * Drag to reorder for a list of equally tall rows. The dragged row follows the
 * pointer outside of React, so a long list only renders when a row changes
 * places.
 */
export function useRowReorder<T>(
  source: readonly T[],
  onMove: (from: number, to: number) => void
) {
  const [drag, setDrag] = useState<Drag | null>(null)
  // The new order reaches `source` a moment after the drop. Showing it from
  // here until then keeps the row from flashing back to where it was.
  const [dropped, setDropped] = useState<T[] | null>(null)
  const [seen, setSeen] = useState(source)
  if (seen !== source) {
    setSeen(source)
    setDropped(null)
  }

  const start = (event: ReactPointerEvent<HTMLElement>, from: number) => {
    const handle = event.currentTarget
    const row = handle.closest("li")
    if (!row || event.button !== 0 || !event.isPrimary) return
    handle.setPointerCapture(event.pointerId)

    const rowHeight = row.offsetHeight
    const originY = event.clientY + window.scrollY
    let clientY = event.clientY
    let to = from
    let frame = 0

    const update = () => {
      const offset = Math.min(
        Math.max(clientY + window.scrollY - originY, -from * rowHeight),
        (source.length - 1 - from) * rowHeight
      )
      row.style.transform = `translateY(${offset}px)`
      const next = from + Math.round(offset / rowHeight)
      if (next === to) return
      to = next
      setDrag({ from, to, rowHeight })
    }
    const scroll = () => {
      if (!row.isConnected) return cancel()
      const above = SCROLL_EDGE - clientY
      const below = clientY - (window.innerHeight - SCROLL_EDGE)
      const speed = above > 0 ? -above : Math.max(below, 0)
      if (speed) {
        window.scrollBy(0, speed / 6)
        update()
      }
      frame = requestAnimationFrame(scroll)
    }
    const move = (moved: PointerEvent) => {
      clientY = moved.clientY
      update()
    }
    const finish = (commit: boolean) => {
      cancelAnimationFrame(frame)
      handle.removeEventListener("pointermove", move)
      handle.removeEventListener("pointerup", drop)
      handle.removeEventListener("pointercancel", cancel)
      document.removeEventListener("keydown", escape, true)
      row.style.transform = ""
      setDrag(null)
      if (!commit || to === from) return
      setDropped(moveItem(source, from, to))
      onMove(from, to)
    }
    const drop = () => finish(true)
    const cancel = () => finish(false)
    const escape = (pressed: KeyboardEvent) => {
      if (pressed.key !== "Escape") return
      pressed.preventDefault()
      pressed.stopPropagation()
      cancel()
    }

    handle.addEventListener("pointermove", move)
    handle.addEventListener("pointerup", drop)
    handle.addEventListener("pointercancel", cancel)
    document.addEventListener("keydown", escape, true)
    setDrag({ from, to, rowHeight })
    frame = requestAnimationFrame(scroll)
  }

  /** How far a row steps aside for the dragged one, in pixels. */
  const shiftOf = (index: number) => {
    if (!drag || index === drag.from) return 0
    if (index > drag.from && index <= drag.to) return -drag.rowHeight
    if (index < drag.from && index >= drag.to) return drag.rowHeight
    return 0
  }

  return {
    items: dropped ?? source,
    dragging: drag !== null,
    draggedIndex: drag?.from,
    shiftOf,
    start,
  }
}
