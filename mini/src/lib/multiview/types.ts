/**
 * Multiview model. Everything under src/lib/multiview is free of Preact and
 * the DOM so `node --test` can run it straight from the .ts source.
 */
export type CellId = string

/** A position on the square grid, in whole grid units. */
export interface Rect {
  x: number
  y: number
  w: number
  h: number
}

/** Fractional grid coordinates, as produced by a pointer. */
export interface GridPoint {
  x: number
  y: number
}

export type Stream =
  | { type: "video"; videoId: string; muted?: boolean }
  | { type: "twitch"; login: string; muted?: boolean }

export type ChatTarget =
  /** First video no other chat serves, optionally preferring the Nth. */
  | { kind: "auto"; prefer?: number }
  /** A fixed stream (`streamId`), on the grid or not. */
  | { kind: "stream"; id: string }

export interface ChatContent {
  type: "chat"
  target: ChatTarget
}

export type CellContent = Stream | ChatContent

export interface Cell {
  /** Owns the player's lifetime; survives every kind of repositioning. */
  id: CellId
  rect: Rect
  /** `null` is an empty cell waiting for something to show. */
  content: CellContent | null
}

export type StreamCell = Cell & { content: Stream }
export type ChatCell = Cell & { content: ChatContent }

/** A cell with no identity yet: part of a preset or a decoded permalink. */
export interface Slot {
  rect: Rect
  content: CellContent | null
}

export interface DecodedLayout {
  /** The source string. */
  id: string
  /** In decoded (sorted) order. */
  slots: Slot[]
  /** Slots that hold or wait for a video: everything but chats. */
  videoCount: number
  chatCount: number
}

export interface NamedLayout extends DecodedLayout {
  name: string
  isDefault: boolean
  portrait: boolean
}
