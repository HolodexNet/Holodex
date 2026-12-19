import { sortCells } from "./grid.ts"
import type {
  Cell,
  CellId,
  ChatCell,
  ChatContent,
  Slot,
  Stream,
  StreamCell,
} from "./types.ts"

let counter = 0

/** Ids only need to be unique within a page session. */
export const newCellId = (): CellId => `c${++counter}`

export const isStreamCell = (cell: Cell): cell is StreamCell =>
  cell.content?.type === "video" || cell.content?.type === "twitch"

export const isChatCell = (cell: Cell): cell is ChatCell =>
  cell.content?.type === "chat"

export const isEmptyCell = (cell: Cell) => cell.content === null

/** Videos in on-screen order, the order chat numbers count through. */
export const streamCells = (cells: readonly Cell[]): StreamCell[] =>
  sortCells(cells.filter(isStreamCell))

export const chatCells = (cells: readonly Cell[]): ChatCell[] =>
  sortCells(cells.filter(isChatCell))

/** Identifies a stream across cells, chats and permalinks. */
export const streamId = (stream: Stream): string =>
  stream.type === "video" ? stream.videoId : `tw:${stream.login}`

export function streamFromId(id: string): Stream {
  return id.startsWith("tw:")
    ? { type: "twitch", login: id.slice(3) }
    : { type: "video", videoId: id }
}

export const autoChat = (prefer?: number): ChatContent => ({
  type: "chat",
  target: prefer === undefined ? { kind: "auto" } : { kind: "auto", prefer },
})

export const instantiate = (slots: readonly Slot[]): Cell[] =>
  slots.map(({ rect, content }) => ({
    id: newCellId(),
    rect: { ...rect },
    content,
  }))

/** Nothing is playing yet, however many cells are waiting for something. */
export const hasNoStreams = (cells: readonly Cell[]) =>
  !cells.some(isStreamCell)
