import { useEffect, useRef, useState } from "preact/hooks"
import {
  cellAt,
  clampRect,
  GRID_SIZE,
  MIN_CELL_SIZE,
  rectsEqual,
} from "../../lib/multiview/grid.ts"
import { settleMove, settleResize } from "../../lib/multiview/layout.ts"
import type {
  Cell,
  CellId,
  GridPoint,
  Rect,
} from "../../lib/multiview/types.ts"
import { CellView } from "./cell.tsx"
import type { CellEnv, GestureKind } from "./env.ts"

type Gesture =
  | { kind: "move" | "resize"; id: CellId; rect: Rect }
  | { kind: "swap"; id: CellId; over: CellId | null }

const DOUBLE_TAP_MS = 400
const DOUBLE_TAP_DISTANCE = 1.5

const pct = (value: number) => `${(value / GRID_SIZE) * 100}%`
const rectStyle = ({ x, y, w, h }: Rect) => ({
  left: pct(x),
  top: pct(y),
  width: pct(w),
  height: pct(h),
})

/**
 * Lays out the cells and runs drags. Cells render in the order they first
 * appeared, never in layout order: moving an iframe in the DOM reloads it, so
 * the DOM order must not follow the grid.
 */
export function Stage({
  env,
  onMove,
  onSwap,
  registerGesture,
}: {
  env: CellEnv
  onMove: (id: CellId, rect: Rect) => void
  onSwap: (a: CellId, b: CellId) => void
  /** Hands the page the function that starts a drag, for `actions`. */
  registerGesture: (
    start: (kind: GestureKind, id: CellId, event: PointerEvent) => void
  ) => void
}) {
  const stage = useRef<HTMLDivElement>(null)
  const order = useRef(new Map<CellId, number>())
  const [gesture, setGesture] = useState<Gesture | null>(null)
  const latest = useRef({ cells: env.cells, onMove, onSwap })
  latest.current = { cells: env.cells, onMove, onSwap }

  for (const cell of env.cells) {
    if (!order.current.has(cell.id))
      order.current.set(cell.id, order.current.size + 1)
  }
  const ordered = [...env.cells].sort(
    (a, b) => order.current.get(a.id)! - order.current.get(b.id)!
  )

  const toGrid = (event: { clientX: number; clientY: number }): GridPoint => {
    const box = stage.current!.getBoundingClientRect()
    return {
      x: ((event.clientX - box.left) / box.width) * GRID_SIZE,
      y: ((event.clientY - box.top) / box.height) * GRID_SIZE,
    }
  }

  useEffect(() => {
    registerGesture((kind, id, event) => {
      if (event.button !== 0 && event.pointerType === "mouse") return
      event.preventDefault()
      const { cells } = latest.current
      const cell = cells.find((c) => c.id === id)
      if (!cell) return
      const start = toGrid(event)
      const origin = cell.rect
      let current: Gesture =
        kind === "swap" ? { kind, id, over: null } : { kind, id, rect: origin }
      setGesture(current)

      const update = (e: PointerEvent) => {
        const point = toGrid(e)
        const { cells } = latest.current
        if (kind === "swap") {
          current = { kind, id, over: cellAt(cells, point, id)?.id ?? null }
        } else {
          const dx = Math.round(point.x - start.x)
          const dy = Math.round(point.y - start.y)
          const wanted =
            kind === "move"
              ? clampRect({ ...origin, x: origin.x + dx, y: origin.y + dy })
              : {
                  ...origin,
                  w: Math.max(MIN_CELL_SIZE, origin.w + dx),
                  h: Math.max(MIN_CELL_SIZE, origin.h + dy),
                }
          const rect =
            (kind === "move"
              ? settleMove(cells, id, wanted)
              : settleResize(cells, id, wanted)) ?? origin
          current = { kind, id, rect }
        }
        setGesture(current)
      }
      const finish = (commit: boolean) => {
        window.removeEventListener("pointermove", update)
        window.removeEventListener("pointerup", onUp)
        window.removeEventListener("pointercancel", onCancel)
        window.removeEventListener("keydown", onKey, true)
        setGesture(null)
        if (!commit) return
        if (current.kind === "swap") {
          if (current.over) latest.current.onSwap(id, current.over)
        } else if (!rectsEqual(current.rect, origin)) {
          latest.current.onMove(id, current.rect)
        }
      }
      const onUp = () => finish(true)
      const onCancel = () => finish(false)
      const onKey = (e: KeyboardEvent) => {
        if (e.key !== "Escape") return
        e.stopPropagation()
        finish(false)
      }
      window.addEventListener("pointermove", update)
      window.addEventListener("pointerup", onUp)
      window.addEventListener("pointercancel", onCancel)
      window.addEventListener("keydown", onKey, true)
    })
  }, [])

  // A double click or double tap on bare grid adds a cell there.
  const lastTap = useRef<{ time: number; point: GridPoint } | null>(null)
  const onGridPointerDown = (event: PointerEvent) => {
    if (event.target !== event.currentTarget) return
    const point = toGrid(event)
    const previous = lastTap.current
    if (
      previous &&
      event.timeStamp - previous.time < DOUBLE_TAP_MS &&
      Math.hypot(point.x - previous.point.x, point.y - previous.point.y) <
        DOUBLE_TAP_DISTANCE
    ) {
      lastTap.current = null
      env.actions.addEmptyAt(point)
    } else {
      lastTap.current = { time: event.timeStamp, point }
    }
  }

  const swapTarget =
    gesture?.kind === "swap" && gesture.over
      ? env.cells.find((c) => c.id === gesture.over)
      : undefined

  return (
    <div
      class={`mv-stage${env.edit ? " is-edit" : ""}`}
      ref={stage}
      onPointerDown={env.edit ? onGridPointerDown : undefined}
    >
      {ordered.map((cell) => (
        <CellView key={cell.id} cell={cell} env={env} />
      ))}
      {env.edit && <GridLines />}
      {gesture && gesture.kind !== "swap" && (
        <div class="mv-ghost" style={rectStyle(gesture.rect)} />
      )}
      {swapTarget && <GhostSwap cell={swapTarget} />}
      {gesture && <div class={`mv-shield is-${gesture.kind}`} />}
    </div>
  )
}

function GhostSwap({ cell }: { cell: Cell }) {
  return (
    <div class="mv-ghost is-swap" style={rectStyle(cell.rect)}>
      <span>Swap places</span>
    </div>
  )
}

function GridLines() {
  const lines = Array.from({ length: GRID_SIZE - 1 }, (_, i) => i + 1)
  return (
    <svg
      class="mv-grid"
      viewBox={`0 0 ${GRID_SIZE} ${GRID_SIZE}`}
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      {lines.map((n) => (
        <g key={n}>
          <line x1={n} y1={0} x2={n} y2={GRID_SIZE} />
          <line x1={0} y1={n} x2={GRID_SIZE} y2={n} />
        </g>
      ))}
    </svg>
  )
}
