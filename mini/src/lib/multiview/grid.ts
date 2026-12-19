import type { Cell, CellId, GridPoint, Rect } from "./types.ts"

/** Both axes are divided into this many units, whatever the screen's shape. */
export const GRID_SIZE = 24
/** Below this a cell has no room for the player's own controls. */
export const MIN_CELL_SIZE = 2

/** Sizes tried, biggest first, when a new cell is dropped into free space. */
const NEW_CELL_SIZES = [
  { w: 4, h: 6 },
  { w: 3, h: 4 },
  { w: MIN_CELL_SIZE, h: MIN_CELL_SIZE },
]

const clamp = (value: number, min: number, max: number) =>
  Math.min(Math.max(value, min), max)

export const rectsEqual = (a: Rect, b: Rect) =>
  a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h

export const rectsCollide = (a: Rect, b: Rect) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h

export const rectContains = (rect: Rect, point: GridPoint) =>
  point.x >= rect.x &&
  point.x < rect.x + rect.w &&
  point.y >= rect.y &&
  point.y < rect.y + rect.h

/** Column first, which is also how encoded layouts sort. */
export const compareRects = (a: Rect, b: Rect) =>
  a.x - b.x || a.y - b.y || a.w - b.w || a.h - b.h

export const sortCells = <T extends Pick<Cell, "rect">>(cells: readonly T[]) =>
  [...cells].sort((a, b) => compareRects(a.rect, b.rect))

/** Whole, on the grid, and at least a unit in each direction. */
export function clampRect(rect: Rect): Rect {
  const w = clamp(Math.round(rect.w) || 1, 1, GRID_SIZE)
  const h = clamp(Math.round(rect.h) || 1, 1, GRID_SIZE)
  return {
    x: clamp(Math.round(rect.x) || 0, 0, GRID_SIZE - w),
    y: clamp(Math.round(rect.y) || 0, 0, GRID_SIZE - h),
    w,
    h,
  }
}

export function cellAt(
  cells: readonly Cell[],
  point: GridPoint,
  ignore?: CellId
): Cell | undefined {
  for (let i = cells.length - 1; i >= 0; i--) {
    const cell = cells[i]
    if (cell.id !== ignore && rectContains(cell.rect, point)) return cell
  }
  return undefined
}

export function isRectFree(
  cells: readonly Cell[],
  rect: Rect,
  ignore?: CellId
): boolean {
  return !cells.some(
    (cell) => cell.id !== ignore && rectsCollide(cell.rect, rect)
  )
}

/** First free position for a new cell, shrinking it in a crowded grid. */
export function findFreeRect(cells: readonly Cell[]): Rect | null {
  for (const { w, h } of NEW_CELL_SIZES) {
    for (let y = 0; y + h <= GRID_SIZE; y++) {
      for (let x = 0; x + w <= GRID_SIZE; x++) {
        const rect = { x, y, w, h }
        if (isRectFree(cells, rect)) return rect
      }
    }
  }
  return null
}

/** The free position nearest `rect` for a dragged cell to rest in. */
export function nearestFreeRect(
  cells: readonly Cell[],
  rect: Rect,
  ignore?: CellId
): Rect | null {
  const size = clampRect(rect)
  let best: Rect | null = null
  let bestDistance = Infinity
  for (let y = 0; y + size.h <= GRID_SIZE; y++) {
    for (let x = 0; x + size.w <= GRID_SIZE; x++) {
      const distance = Math.abs(x - size.x) + Math.abs(y - size.y)
      if (distance >= bestDistance) continue
      const candidate = { x, y, w: size.w, h: size.h }
      if (isRectFree(cells, candidate, ignore)) {
        best = candidate
        bestDistance = distance
      }
    }
  }
  return best
}

/**
 * A resized rect shrunk, if needed, to the biggest free one that keeps the
 * origin, so dragging a corner into a neighbour stops at its edge.
 */
export function fitResize(
  cells: readonly Cell[],
  rect: Rect,
  ignore: CellId
): Rect | null {
  const wanted = {
    ...rect,
    w: clamp(rect.w, MIN_CELL_SIZE, GRID_SIZE - rect.x),
    h: clamp(rect.h, MIN_CELL_SIZE, GRID_SIZE - rect.y),
  }
  let best: Rect | null = null
  for (let w = wanted.w; w >= MIN_CELL_SIZE; w--) {
    for (let h = wanted.h; h >= MIN_CELL_SIZE; h--) {
      if (best && w * h <= best.w * best.h) continue
      const candidate = { ...wanted, w, h }
      if (isRectFree(cells, candidate, ignore)) best = candidate
    }
  }
  return best
}

/** A new cell at the pointer, as big as fits there; else the nearest gap. */
export function rectForNewCellAt(
  cells: readonly Cell[],
  point: GridPoint
): Rect | null {
  for (const { w, h } of NEW_CELL_SIZES) {
    const rect = clampRect({
      x: Math.floor(point.x) - Math.floor(w / 2),
      y: Math.floor(point.y) - Math.floor(h / 2),
      w,
      h,
    })
    if (isRectFree(cells, rect)) return rect
  }
  return null
}
