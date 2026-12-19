import {
  chatCells,
  isStreamCell,
  streamCells,
  streamFromId,
  streamId,
} from "./cells.ts"
import type { Cell, CellId, Stream } from "./types.ts"

export interface ResolvedChat {
  stream: Stream | null
  /** The cell showing that stream, when it is on the grid. */
  sourceCellId: CellId | null
}

/**
 * What every chat cell shows. Fixed choices are honoured first; an automatic
 * chat then takes the video it prefers, or else the first one nothing else
 * serves, so new chats add coverage instead of duplicating it.
 */
export function resolveChats(
  cells: readonly Cell[]
): ReadonlyMap<CellId, ResolvedChat> {
  const videos = streamCells(cells)
  const served = new Set<CellId>()
  const resolved = new Map<CellId, ResolvedChat>()
  const autos: { id: CellId; prefer?: number }[] = []

  for (const cell of chatCells(cells)) {
    const { target } = cell.content
    if (target.kind === "auto") {
      autos.push({ id: cell.id, prefer: target.prefer })
      continue
    }
    const source = videos.find((v) => streamId(v.content) === target.id)
    if (source) served.add(source.id)
    resolved.set(cell.id, {
      stream: source?.content ?? streamFromId(target.id),
      sourceCellId: source?.id ?? null,
    })
  }

  for (const { id, prefer } of autos) {
    const preferred = prefer === undefined ? undefined : videos[prefer]
    const source =
      (preferred && !served.has(preferred.id) ? preferred : undefined) ??
      videos.find((v) => !served.has(v.id)) ??
      preferred ??
      videos[0]
    if (source) served.add(source.id)
    resolved.set(id, {
      stream: source?.content ?? null,
      sourceCellId: source?.id ?? null,
    })
  }
  return resolved
}

/** Fixes automatic chats to their current video so rearranging keeps pairs. */
export function pinChats(cells: readonly Cell[]): Cell[] {
  const resolved = resolveChats(cells)
  return cells.map((cell) => {
    if (cell.content?.type !== "chat" || cell.content.target.kind !== "auto")
      return cell
    const stream = resolved.get(cell.id)?.stream
    if (!stream) return cell
    return {
      ...cell,
      content: {
        type: "chat",
        target: { kind: "stream", id: streamId(stream) },
      },
    }
  })
}

/**
 * Chats that were following streams no cell shows any more go back to
 * choosing for themselves instead of sitting beside videos they could serve.
 */
export function releaseChatsOf(
  cells: readonly Cell[],
  gone: ReadonlySet<string>
): Cell[] {
  if (!gone.size) return cells as Cell[]
  const shown = new Set(
    cells.filter(isStreamCell).map((c) => streamId(c.content))
  )
  return cells.map((cell) => {
    if (cell.content?.type !== "chat" || cell.content.target.kind !== "stream")
      return cell
    const { id } = cell.content.target
    if (!gone.has(id) || shown.has(id)) return cell
    return { ...cell, content: { type: "chat", target: { kind: "auto" } } }
  })
}

/**
 * A colour for each video, shared with the chats serving it so the pairs read
 * at a glance. The golden angle keeps neighbours distinct at any count.
 */
export function accentHues(
  cells: readonly Cell[]
): ReadonlyMap<CellId, number> {
  return new Map(
    streamCells(cells).map((cell, index) => [
      cell.id,
      (205 + index * 137.5) % 360,
    ])
  )
}

export const youtubeChatUrl = (videoId: string, hostname: string) =>
  `https://www.youtube.com/live_chat?${new URLSearchParams({
    v: videoId,
    embed_domain: hostname,
    dark_theme: "1",
  })}`

export const twitchChatUrl = (login: string, hostname: string) =>
  `https://www.twitch.tv/embed/${encodeURIComponent(login)}/chat?parent=${encodeURIComponent(hostname)}&darkpopout`

export const twitchPlayerUrl = (
  login: string,
  hostname: string,
  muted: boolean
) =>
  `https://player.twitch.tv/?${new URLSearchParams({
    channel: login,
    parent: hostname,
    autoplay: "true",
    muted: String(muted),
  })}`
