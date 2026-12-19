import type { ComponentChildren } from "preact"
import { useState } from "preact/hooks"
import { streamCells, streamId } from "../../lib/multiview/cells.ts"
import {
  twitchChatUrl,
  youtubeChatUrl,
  type ResolvedChat,
} from "../../lib/multiview/chat.ts"
import type { ChatCell as ChatCellType } from "../../lib/multiview/types.ts"
import type { CellEnv } from "./env.ts"
import { CloseIcon, MoveIcon, ReloadIcon } from "./icons.tsx"
import { hub } from "./players.ts"

/**
 * A chat frame with a header that picks which video it follows. The header
 * stays visible (unlike a video's overlay) because an iframe it would hide
 * behind cannot be hovered on a phone.
 */
export function ChatCell({
  cell,
  resolved,
  env,
}: {
  cell: ChatCellType
  resolved?: ResolvedChat
  env: CellEnv
}) {
  const { actions } = env
  const [forced, setForced] = useState<string | null>(null)
  const { target } = cell.content
  const stream = resolved?.stream ?? null
  const info = resolved?.sourceCellId
    ? hub.info(resolved.sourceCellId)
    : undefined
  const meta = stream && env.describe(stream, info)

  const videos = streamCells(env.cells)
  const fixedOffGrid =
    target.kind === "stream" &&
    !videos.some((v) => streamId(v.content) === target.id)
  const selected = target.kind === "auto" ? "auto" : target.id

  const onChange = (value: string) => {
    actions.setChatTarget(
      cell.id,
      value === "auto" ? { kind: "auto" } : { kind: "stream", id: value }
    )
  }

  // Only YouTube streams that are known to have ended lack a live chat.
  const ended =
    stream?.type === "video" &&
    info?.isLive === false &&
    !env.knownIds.has(stream.videoId) &&
    forced !== stream.videoId

  const reloadKey = env.reloadKeys[cell.id] ?? 0

  return (
    <div class="mv-chat">
      <div class="mv-chat-head">
        <button
          type="button"
          class="mv-btn mv-btn-icon mv-grip"
          aria-label="Move: drag onto another cell to swap places"
          title="Drag onto another cell to swap places"
          onPointerDown={(event) =>
            actions.startGesture("swap", cell.id, event)
          }
        >
          <MoveIcon />
        </button>
        <i class="mv-dot" />
        <select
          class="mv-select"
          value={selected}
          aria-label="Video this chat follows"
          title="Video this chat follows"
          onChange={(event) => onChange(event.currentTarget.value)}
          disabled={!videos.length && !fixedOffGrid}
        >
          <option value="auto">
            {target.kind === "auto" && meta ? `Auto: ${meta.name}` : "Auto"}
          </option>
          {videos.map((video) => (
            <option key={video.id} value={streamId(video.content)}>
              {env.describe(video.content, hub.info(video.id)).name}
            </option>
          ))}
          {fixedOffGrid && (
            <option value={target.id}>
              {stream ? env.describe(stream).name : target.id}
            </option>
          )}
        </select>
        <button
          type="button"
          class="mv-btn mv-btn-icon"
          aria-label="Reload chat"
          title="Reload chat"
          onClick={() => actions.reload(cell.id)}
        >
          <ReloadIcon />
        </button>
        <button
          type="button"
          class="mv-btn mv-btn-icon"
          aria-label="Clear cell"
          title="Clear cell"
          onClick={() => actions.clear(cell.id)}
        >
          <CloseIcon />
        </button>
      </div>
      <div class="mv-chat-body">
        {!stream ? (
          <Note>Chat shows up here once a video is added.</Note>
        ) : ended ? (
          <Note>
            <p>Chat replay isn't available here.</p>
            <button
              type="button"
              class="mv-btn mv-btn-text"
              onClick={() =>
                setForced(stream.type === "video" ? stream.videoId : null)
              }
            >
              Try the live chat anyway
            </button>
          </Note>
        ) : (
          <iframe
            key={reloadKey}
            class="mv-frame"
            title={`Chat: ${meta?.name ?? ""}`}
            src={
              stream.type === "video"
                ? youtubeChatUrl(stream.videoId, location.hostname)
                : twitchChatUrl(stream.login, location.hostname)
            }
            allow="clipboard-write"
          />
        )}
      </div>
    </div>
  )
}

function Note({ children }: { children: ComponentChildren }) {
  return <div class="mv-note">{children}</div>
}
