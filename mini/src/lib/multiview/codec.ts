import { instantiate, isChatCell, isStreamCell, streamId } from "./cells.ts"
import { clampRect } from "./grid.ts"
import type {
  Cell,
  ChatTarget,
  DecodedLayout,
  Rect,
  Slot,
  Stream,
} from "./types.ts"

/**
 * The compact layout format shared with Holodex v4 permalinks:
 *
 *     <x><y><w><h>[content],...
 *
 * One alphabet character per coordinate. Content is empty, an 11-character
 * YouTube id (optionally followed by a label), `twitch<login>`, or a chat:
 * `chat`, `chat<N>` (the Nth video in decoded order) or `chat-<stream>`.
 * Anything else reads as an empty cell, so newer links degrade gracefully.
 */
const ALPHABET =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_."
const MAX_COORDINATE = ALPHABET.length - 1
/** Far beyond any usable layout; a crafted link must not spawn endless players. */
const MAX_CELLS = 64
const YOUTUBE_ID = /^[\w-]{11}$/
const TWITCH_LOGIN = /^[a-zA-Z0-9_]{1,25}$/

export const encodeRect = ({ x, y, w, h }: Rect) =>
  [x, y, w, h].map((value) => ALPHABET[value]).join("")

const isEncodable = ({ x, y, w, h }: Rect) =>
  [x, y, w, h].every((value) => value >= 0 && value <= MAX_COORDINATE)

const encodeStream = (stream: Stream) =>
  stream.type === "video" ? stream.videoId : `twitch${stream.login}`

function decodeStream(content: string): Stream | null {
  if (content.startsWith("twitch")) {
    const login = content.slice("twitch".length)
    return TWITCH_LOGIN.test(login)
      ? { type: "twitch", login: login.toLowerCase() }
      : null
  }
  const id = content.slice(0, 11)
  // Whatever follows the id is a label for image rendering, not for us.
  return YOUTUBE_ID.test(id) ? { type: "video", videoId: id } : null
}

function decodeChat(content: string): ChatTarget | null {
  const numbered = /^chat(\d{0,3})$/.exec(content)
  if (numbered) {
    return numbered[1]
      ? { kind: "auto", prefer: Number(numbered[1]) }
      : { kind: "auto" }
  }
  if (content.startsWith("chat-")) {
    const stream = decodeStream(content.slice("chat-".length))
    return stream && { kind: "stream", id: streamId(stream) }
  }
  return null
}

/** `undefined` drops the cell (control panels), `null` keeps it empty. */
function decodeSlot(part: string): Slot | null | undefined {
  if (part.length < 4) return null
  const [x, y, w, h] = [...part.slice(0, 4)].map((c) => ALPHABET.indexOf(c))
  if (x < 0 || y < 0 || w < 0 || h < 0) return null
  const rect = clampRect({ x, y, w, h })
  const content = part.slice(4)
  if (!content) return { rect, content: null }
  if (content.startsWith("control")) return undefined
  const target = decodeChat(content)
  if (target) return { rect, content: { type: "chat", target } }
  // Twitch VODs have no embeddable player here.
  if (content.startsWith("twitch:v")) return { rect, content: null }
  return { rect, content: decodeStream(content) }
}

/** `null` for input that is not a layout at all. */
export function decodeLayout(encoded: string): DecodedLayout | null {
  // Sorting is part of the format: `chat2` counts through videos in this order.
  const parts = encoded.split(",").filter(Boolean).sort().slice(0, MAX_CELLS)
  const slots: Slot[] = []
  for (const part of parts) {
    const slot = decodeSlot(part)
    if (slot === null) return null
    if (slot) slots.push(slot)
  }
  if (!slots.length) return null
  const chatCount = slots.filter((s) => s.content?.type === "chat").length
  return {
    id: encoded,
    slots,
    videoCount: slots.length - chatCount,
    chatCount,
  }
}

export const decodeToCells = (encoded: string): Cell[] | null => {
  const layout = decodeLayout(encoded)
  return layout && instantiate(layout.slots)
}

/** Permalink form: videos included, chat targets numbered like v4 does. */
export function encodeLayout(
  cells: readonly Cell[],
  { includeVideo = true }: { includeVideo?: boolean } = {}
): string {
  const encoded = cells
    .filter((cell) => isEncodable(cell.rect))
    .map((cell) => ({ cell, prefix: encodeRect(cell.rect) }))
    .sort((a, b) => (a.prefix < b.prefix ? -1 : a.prefix > b.prefix ? 1 : 0))

  // Numbered the way decodeLayout will count them, not how the array is ordered.
  const sortedVideos = encoded.filter(({ cell }) => isStreamCell(cell))
  const indexOfStream = (id: string) =>
    sortedVideos.findIndex(
      ({ cell }) => isStreamCell(cell) && streamId(cell.content) === id
    )

  const encodeChat = (target: ChatTarget) => {
    if (target.kind === "auto") return `chat${target.prefer ?? ""}`
    const index = indexOfStream(target.id)
    if (index >= 0) return `chat${index}`
    if (!includeVideo) return "chat"
    return target.id.startsWith("tw:")
      ? `chat-twitch${target.id.slice(3)}`
      : `chat-${target.id}`
  }

  return encoded
    .map(({ cell, prefix }) => {
      if (isChatCell(cell)) return prefix + encodeChat(cell.content.target)
      if (includeVideo && isStreamCell(cell))
        return prefix + encodeStream(cell.content)
      return prefix
    })
    .join(",")
}

export const permalinkPath = (cells: readonly Cell[]) =>
  `/multiview/${encodeURIComponent(encodeLayout(cells))}`
