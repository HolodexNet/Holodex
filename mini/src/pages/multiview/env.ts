import type { LiveData } from "../../../shared/live.ts"
import type { ResolvedChat } from "../../lib/multiview/chat.ts"
import type {
  Cell,
  CellId,
  ChatTarget,
  GridPoint,
  Stream,
} from "../../lib/multiview/types.ts"
import type { PlayerInfo } from "./players.ts"

export interface StreamMeta {
  /** Channel name, or the best stand-in the player can offer. */
  name: string
  title?: string
  photo?: string
}

/** Looks a stream up in the live list, falling back to what its player knows. */
export type Describe = (stream: Stream, info?: PlayerInfo) => StreamMeta

export function makeDescribe(data: LiveData | null): Describe {
  const videos = new Map(data?.videos.map((video) => [video.id, video]))
  return (stream, info) => {
    if (stream.type === "twitch") return { name: stream.login }
    const video = videos.get(stream.videoId)
    const channel = video && data?.channels[video.channelId]
    return {
      name: channel?.name ?? info?.author ?? stream.videoId,
      title: video?.title ?? info?.title,
      photo: channel?.photo,
    }
  }
}

export type GestureKind = "move" | "resize" | "swap"

export interface CellActions {
  pick(cellId: CellId): void
  addChatTo(cellId: CellId): void
  clear(cellId: CellId): void
  remove(cellId: CellId): void
  reload(cellId: CellId): void
  setChatTarget(cellId: CellId, target: ChatTarget): void
  startGesture(kind: GestureKind, cellId: CellId, event: PointerEvent): void
  addEmptyAt(point: GridPoint): void
}

/** Everything a cell needs to draw itself, shared by all cells of a render. */
export interface CellEnv {
  cells: readonly Cell[]
  edit: boolean
  hues: ReadonlyMap<CellId, number>
  chats: ReadonlyMap<CellId, ResolvedChat>
  describe: Describe
  /** Ids the live list knows as live or upcoming; their chat is embeddable. */
  knownIds: ReadonlySet<string>
  reloadKeys: Readonly<Record<CellId, number>>
  noStreams: boolean
  actions: CellActions
}
