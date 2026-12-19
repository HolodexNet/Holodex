import {
  autoChat,
  chatCells,
  hasNoStreams,
  instantiate,
  isChatCell,
  isEmptyCell,
  isStreamCell,
  newCellId,
  streamCells,
  streamId,
} from "./cells.ts"
import { pinChats, releaseChatsOf } from "./chat.ts"
import { decodeLayout } from "./codec.ts"
import {
  cellAt,
  compareRects,
  findFreeRect,
  fitResize,
  nearestFreeRect,
  rectForNewCellAt,
  rectsEqual,
  sortCells,
} from "./grid.ts"
import { PRESETS, pickAutoPreset } from "./presets.ts"
import type {
  Cell,
  CellContent,
  CellId,
  DecodedLayout,
  GridPoint,
  Rect,
  Stream,
} from "./types.ts"

/**
 * Every change a layout can undergo, as functions from one list of cells to
 * the next. A cell whose content survives keeps its id: that is what stops a
 * player reloading, because its frame only ever moves on screen.
 */

const isStream = (content: CellContent): content is Stream =>
  content.type === "video" || content.type === "twitch"

/** The empty starting layout: one big video slot and a chat beside it. */
export function emptyLayout(): Cell[] {
  return instantiate(decodeLayout("AAUY,UAEYchat0")!.slots)
}

const signature = (rects: readonly Rect[]) =>
  [...rects]
    .sort(compareRects)
    .map(({ x, y, w, h }) => `${x},${y},${w},${h}`)
    .join(";")

/** Whether the cells form one of the presets, so may be replaced freely. */
export function matchesPreset(cells: readonly Cell[]): boolean {
  const current = signature(cells.map((cell) => cell.rect))
  return PRESETS.some(
    (preset) =>
      preset.slots.length === cells.length &&
      signature(preset.slots.map((slot) => slot.rect)) === current
  )
}

export interface Applied {
  cells: Cell[]
  /** Videos and chats that had no slot in the new layout. */
  dropped: number
}

/**
 * Puts the current videos and chats into a layout's slots in on-screen order.
 * Each keeps its id, so its player keeps running, and chats keep following the
 * video they served.
 */
export function applyLayout(
  current: readonly Cell[],
  layout: DecodedLayout
): Applied {
  const pinned = pinChats(current)
  const videos = streamCells(pinned)
  const chats = chatCells(pinned)

  const next = instantiate(layout.slots).map((slot) => {
    const donor = slot.content?.type === "chat" ? chats.shift() : videos.shift()
    return donor ? { ...slot, id: donor.id, content: donor.content } : slot
  })
  const lost = new Set(videos.map((cell) => streamId(cell.content)))
  return {
    cells: releaseChatsOf(next, lost),
    dropped: videos.length + chats.length,
  }
}

export interface Added {
  cells: Cell[]
  placed: boolean
}

/**
 * Finds a place for a stream: an empty cell if there is one, else free room on
 * a hand-made layout, else the next auto-layout preset.
 */
export function addStream(cells: readonly Cell[], stream: Stream): Added {
  const content: Stream = { ...stream, muted: !hasNoStreams(cells) }
  const empty = sortCells(cells.filter(isEmptyCell))[0]
  if (empty)
    return { cells: setContent(cells, empty.id, content), placed: true }

  const fresh = (rect: Rect): Cell => ({ id: newCellId(), rect, content })
  if (!matchesPreset(cells)) {
    const rect = findFreeRect(cells)
    if (rect) return { cells: [...cells, fresh(rect)], placed: true }
  }

  const preset = pickAutoPreset(
    streamCells(cells).length + 1,
    cells.filter(isChatCell).length
  )
  if (preset) {
    const { cells: laid } = applyLayout(cells, preset)
    const slot = sortCells(laid.filter(isEmptyCell))[0]
    if (slot) return { cells: setContent(laid, slot.id, content), placed: true }
  }
  const rect = findFreeRect(cells)
  return rect
    ? { cells: [...cells, fresh(rect)], placed: true }
    : { cells: cells as Cell[], placed: false }
}

/** Gives a cell new content; chats fixed on its old stream follow along. */
export function setContent(
  cells: readonly Cell[],
  id: CellId,
  content: CellContent | null
): Cell[] {
  const old = cells.find((cell) => cell.id === id)?.content
  const next = cells.map((cell) =>
    cell.id === id ? { ...cell, content } : cell
  )
  if (!old || !isStream(old)) return next
  const oldId = streamId(old)
  if (content && isStream(content) && streamId(content) === oldId) return next

  const stillShown = next.some(
    (cell) =>
      cell.content && isStream(cell.content) && streamId(cell.content) === oldId
  )
  if (stillShown) return next
  if (!content || !isStream(content)) {
    return releaseChatsOf(next, new Set([oldId]))
  }
  const target = { kind: "stream" as const, id: streamId(content) }
  return next.map((cell) =>
    cell.content?.type === "chat" &&
    cell.content.target.kind === "stream" &&
    cell.content.target.id === oldId
      ? { ...cell, content: { type: "chat" as const, target } }
      : cell
  )
}

/** Empties a cell but leaves its slot on the grid. */
export const clearCell = (cells: readonly Cell[], id: CellId) =>
  setContent(cells, id, null)

export const removeCell = (cells: readonly Cell[], id: CellId): Cell[] =>
  setContent(cells, id, null).filter((cell) => cell.id !== id)

/** A new chat in free space, else in an empty cell, else `null`. */
export function addChat(cells: readonly Cell[]): Cell[] | null {
  const content = autoChat()
  const rect = findFreeRect(cells)
  if (rect) return [...cells, { id: newCellId(), rect, content }]
  const empty = sortCells(cells.filter(isEmptyCell))[0]
  return empty ? setContent(cells, empty.id, content) : null
}

/** A new empty cell where the grid was double-clicked, or `null` if crowded. */
export function addEmptyCellAt(
  cells: readonly Cell[],
  point: GridPoint
): Cell[] | null {
  if (cellAt(cells, point)) return null
  const rect =
    rectForNewCellAt(cells, point) ??
    nearestFreeRect(cells, {
      x: Math.floor(point.x),
      y: Math.floor(point.y),
      w: 2,
      h: 2,
    })
  return rect ? [...cells, { id: newCellId(), rect, content: null }] : null
}

/** Swaps two cells' places; chats stay with their videos. */
export function swapRects(
  cells: readonly Cell[],
  a: CellId,
  b: CellId
): Cell[] {
  const rectA = cells.find((cell) => cell.id === a)?.rect
  const rectB = cells.find((cell) => cell.id === b)?.rect
  if (!rectA || !rectB || a === b) return cells as Cell[]
  return pinChats(cells).map((cell) =>
    cell.id === a
      ? { ...cell, rect: rectB }
      : cell.id === b
        ? { ...cell, rect: rectA }
        : cell
  )
}

/** Where a dragged cell would come to rest: its spot, or the nearest free one. */
export const settleMove = (cells: readonly Cell[], id: CellId, rect: Rect) =>
  nearestFreeRect(cells, rect, id)

/** Where a resized cell ends up: as asked, or as big as fits. */
export const settleResize = (cells: readonly Cell[], id: CellId, rect: Rect) =>
  fitResize(cells, rect, id)

export function setRect(
  cells: readonly Cell[],
  id: CellId,
  rect: Rect
): Cell[] {
  const current = cells.find((cell) => cell.id === id)
  if (!current || rectsEqual(current.rect, rect)) return cells as Cell[]
  return pinChats(cells).map((cell) =>
    cell.id === id ? { ...cell, rect } : cell
  )
}

/** The first video plays with sound; a permalink should not blast every tab. */
export function withInitialMute(cells: readonly Cell[]): Cell[] {
  const first = streamCells(cells)[0]?.id
  return cells.map((cell) =>
    isStreamCell(cell)
      ? { ...cell, content: { ...cell.content, muted: cell.id !== first } }
      : cell
  )
}
