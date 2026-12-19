import { useEffect, useRef, useState } from "preact/hooks"
import { GRID_SIZE } from "../../lib/multiview/grid.ts"
import type { Cell } from "../../lib/multiview/types.ts"
import { ChatCell } from "./chat-cell.tsx"
import type { CellEnv } from "./env.ts"
import { ChatIcon, CloseIcon, MenuDotsIcon, VideoIcon } from "./icons.tsx"
import { StreamOverlay } from "./overlay.tsx"
import { hub } from "./players.ts"
import { TwitchSurface, YoutubeSurface } from "./surfaces.tsx"

const AUTO_HIDE_MS = 4500

const pct = (value: number) => `${(value / GRID_SIZE) * 100}%`

/**
 * One cell. Its element is keyed by cell id by the stage and never changes
 * parent, so only the position styles move: iframes are not re-mounted.
 */
export function CellView({ cell, env }: { cell: Cell; env: CellEnv }) {
  const { rect, content } = cell
  const { actions, edit } = env
  const [open, setOpen] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)

  // Touch has no hover, so a tapped-open strip hides itself again.
  const keepOpen = () => {
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setOpen(false), AUTO_HIDE_MS)
  }
  useEffect(() => () => clearTimeout(timer.current), [])

  const stream =
    content?.type === "video" || content?.type === "twitch" ? content : null
  const resolved = content?.type === "chat" ? env.chats.get(cell.id) : undefined
  const hue =
    env.hues.get(cell.id) ??
    (resolved?.sourceCellId ? env.hues.get(resolved.sourceCellId) : undefined)
  const info = stream ? hub.info(cell.id) : undefined
  const meta = stream ? env.describe(stream, info) : undefined
  const reloadKey = env.reloadKeys[cell.id] ?? 0

  return (
    <div
      class={`mv-cell${hue === undefined ? "" : " has-accent"}${
        edit ? " is-edit" : ""
      }`}
      data-kind={content?.type ?? "empty"}
      style={{
        left: pct(rect.x),
        top: pct(rect.y),
        width: pct(rect.w),
        height: pct(rect.h),
        "--hue": hue === undefined ? undefined : String(Math.round(hue)),
      }}
    >
      <div class="mv-cell-body">
        {content === null && (
          <div class="mv-empty">
            {env.noStreams ? (
              <>
                <h2>Watch several streams at once</h2>
                <p>
                  Pick a live stream, paste a YouTube or Twitch link, or choose
                  a layout from the toolbar.
                </p>
              </>
            ) : (
              <p>Empty cell</p>
            )}
            <div class="mv-empty-actions">
              <button
                type="button"
                class="mv-btn mv-btn-primary"
                onClick={() => actions.pick(cell.id)}
              >
                <VideoIcon /> Add video
              </button>
              <button
                type="button"
                class="mv-btn"
                onClick={() => actions.addChatTo(cell.id)}
              >
                <ChatIcon /> Add chat
              </button>
            </div>
          </div>
        )}
        {content?.type === "video" && (
          <YoutubeSurface
            key={reloadKey}
            cellId={cell.id}
            videoId={content.videoId}
            muted={content.muted ?? false}
          />
        )}
        {content?.type === "twitch" && (
          <TwitchSurface
            key={reloadKey}
            login={content.login}
            muted={content.muted ?? false}
          />
        )}
        {content?.type === "chat" && (
          <ChatCell cell={{ ...cell, content }} resolved={resolved} env={env} />
        )}
      </div>
      {stream && meta && !edit && (
        <>
          <StreamOverlay
            cell={cell}
            stream={stream}
            info={info}
            meta={meta}
            actions={actions}
            open={open}
            onTouch={keepOpen}
          />
          <button
            type="button"
            class="mv-btn mv-btn-icon mv-handle"
            aria-label="Show controls"
            title="Show controls"
            onClick={() => {
              setOpen((value) => !value)
              keepOpen()
            }}
          >
            <MenuDotsIcon />
          </button>
        </>
      )}
      {edit && (
        <div
          class="mv-edit"
          onPointerDown={(event) =>
            actions.startGesture("move", cell.id, event)
          }
        >
          <span class="mv-edit-label">
            {meta?.name ?? (content?.type === "chat" ? "Chat" : "Empty")}
          </span>
          <button
            type="button"
            class="mv-btn mv-btn-icon mv-edit-delete"
            aria-label="Delete cell"
            title="Delete cell"
            onPointerDown={(event) => event.stopPropagation()}
            onClick={() => actions.remove(cell.id)}
          >
            <CloseIcon />
          </button>
          <span
            class="mv-edit-resize"
            role="presentation"
            onPointerDown={(event) => {
              event.stopPropagation()
              actions.startGesture("resize", cell.id, event)
            }}
          />
        </div>
      )}
    </div>
  )
}
