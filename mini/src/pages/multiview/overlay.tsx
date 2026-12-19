import type { Cell, Stream } from "../../lib/multiview/types.ts"
import { youtubeWatchUrl } from "../../lib/format.ts"
import type { CellActions, StreamMeta } from "./env.ts"
import {
  CloseIcon,
  ExternalIcon,
  MoveIcon,
  PauseIcon,
  PlayIcon,
  ReloadIcon,
  ReplaceIcon,
  SoloIcon,
  VolumeIcon,
  VolumeOffIcon,
} from "./icons.tsx"
import { hub, type PlayerInfo } from "./players.ts"

/**
 * The strip of controls over a video. It is invisible and click-through until
 * the cell is hovered, focused or tapped open, so the player keeps its own
 * controls the rest of the time.
 */
export function StreamOverlay({
  cell,
  stream,
  info,
  meta,
  actions,
  open,
  onTouch,
}: {
  cell: Cell
  stream: Stream
  info?: PlayerInfo
  meta: StreamMeta
  actions: CellActions
  open: boolean
  /** Any interaction with the strip, to keep a tapped-open strip alive. */
  onTouch: () => void
}) {
  const id = cell.id
  const youtube = stream.type === "video"
  const playing = info?.state === "playing" || info?.state === "buffering"
  const muted = info?.muted ?? false
  const external = youtube
    ? youtubeWatchUrl(stream.videoId)
    : `https://www.twitch.tv/${stream.login}`

  return (
    <div
      class={`mv-overlay${open ? " is-open" : ""}`}
      onPointerDown={onTouch}
      role="toolbar"
      aria-label={`Controls for ${meta.name}`}
    >
      <div class="mv-bar">
        <span class="mv-bar-name" title={meta.title ?? meta.name}>
          <i class="mv-dot" />
          <span>{meta.name}</span>
        </span>
        {youtube && (
          <>
            <button
              type="button"
              class="mv-btn mv-btn-icon"
              aria-label={playing ? "Pause" : "Play"}
              title={playing ? "Pause" : "Play"}
              onClick={() => (playing ? hub.pause(id) : hub.play(id))}
            >
              {playing ? <PauseIcon /> : <PlayIcon />}
            </button>
            <button
              type="button"
              class="mv-btn mv-btn-icon"
              aria-label={muted ? "Unmute" : "Mute"}
              aria-pressed={muted}
              title={muted ? "Unmute" : "Mute"}
              onClick={() => hub.setMuted(id, !muted)}
            >
              {muted ? <VolumeOffIcon /> : <VolumeIcon />}
            </button>
            <input
              class="mv-volume"
              type="range"
              min={0}
              max={100}
              value={muted ? 0 : (info?.volume ?? 100)}
              aria-label="Volume"
              title="Volume"
              onInput={(event) =>
                hub.setVolume(id, Number(event.currentTarget.value))
              }
            />
            <button
              type="button"
              class="mv-btn mv-btn-icon"
              aria-label="Solo audio: mute every other video"
              title="Solo audio: mute every other video"
              onClick={() => hub.solo(id)}
            >
              <SoloIcon />
            </button>
          </>
        )}
        <button
          type="button"
          class="mv-btn mv-btn-icon"
          aria-label="Reload"
          title="Reload this player"
          onClick={() => actions.reload(id)}
        >
          <ReloadIcon />
        </button>
        <button
          type="button"
          class="mv-btn mv-btn-icon"
          aria-label="Replace video"
          title="Replace video"
          onClick={() => actions.pick(id)}
        >
          <ReplaceIcon />
        </button>
        <a
          class="mv-btn mv-btn-icon"
          href={external}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={youtube ? "Open on YouTube" : "Open on Twitch"}
          title={youtube ? "Open on YouTube" : "Open on Twitch"}
        >
          <ExternalIcon />
        </a>
        <button
          type="button"
          class="mv-btn mv-btn-icon mv-grip"
          aria-label="Move: drag onto another cell to swap places"
          title="Drag onto another cell to swap places"
          onPointerDown={(event) => actions.startGesture("swap", id, event)}
        >
          <MoveIcon />
        </button>
        <button
          type="button"
          class="mv-btn mv-btn-icon"
          aria-label="Clear cell"
          title="Clear cell"
          onClick={() => actions.clear(id)}
        >
          <CloseIcon />
        </button>
      </div>
    </div>
  )
}
