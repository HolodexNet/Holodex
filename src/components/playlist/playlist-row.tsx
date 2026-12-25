import {
  memo,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
} from "react"
import { Link } from "react-router"
import { cn } from "cn"

import {
  ArrowLineDownIcon,
  ArrowLineUpIcon,
  DotsSixVerticalIcon,
  PlayIcon,
  TrashIcon,
  XIcon,
} from "@/components/icons"
import { PauseIcon } from "@/components/music/player/icons"
import { useSelectableVideo } from "@/components/selection/use-selectable-video"
import { Button } from "@/components/ui/button"
import { DropdownMenuItem } from "@/components/ui/dropdown-menu"
import { useRightClickMenu } from "@/components/video/use-right-click-menu"
import { VideoThumbnail } from "@/components/video/video-card"
import { VideoMenu } from "@/components/video/video-menu"
import { VideoTime } from "@/components/video/video-time"
import { useT } from "@/lib/i18n"
import {
  canPlayVideo,
  playlistSourceId,
  playlistWatchPath,
} from "@/lib/playlists/playback"
import { formatDuration } from "@/lib/time"
import type { Video } from "@/lib/types"
import { channelName, videoTitle } from "@/lib/video"
import { useMusicPlayer } from "@/stores/music-player"
import { useSettings } from "@/stores/settings"

interface PlaylistRowProps {
  playlistId: number
  video: Video
  index: number
  last: boolean
  editable: boolean
  /** Off while a filter hides part of the list. */
  movable: boolean
  dragging: boolean
  dragged: boolean
  shift: number
  onPlay: (video: Video) => void
  onRemove: (video: Video) => void
  onMove: (from: number, to: number) => void
  onMoveToEdge: (from: number, edge: "top" | "bottom") => void
  onGrab: (event: PointerEvent<HTMLElement>, index: number) => void
}

function PlaylistRowImpl({
  playlistId,
  video,
  index,
  last,
  editable,
  movable,
  dragging,
  dragged,
  shift,
  onPlay,
  onRemove,
  onMove,
  onMoveToEdge,
  onGrab,
}: PlaylistRowProps) {
  const { t } = useT()
  const preferEnglish = useSettings((s) => s.useEnglishName)
  const hideThumbnail = useSettings((s) => s.hideThumbnail)
  const selection = useSelectableVideo(video)
  const menu = useRightClickMenu()
  const current = useMusicPlayer(
    (s) =>
      s.source?.id === playlistSourceId(playlistId) &&
      s.current?.id === video.id
  )
  const playing = useMusicPlayer((s) => current && s.playing)

  const title = videoTitle(video, preferEnglish)
  const watchHref = playlistWatchPath(video.id, playlistId)
  const playable = canPlayVideo(video)
  const showHandle = movable && !selection.enabled

  const play = (event: MouseEvent) => {
    if (!playable || event.ctrlKey || event.metaKey || event.shiftKey) return
    event.preventDefault()
    if (current) useMusicPlayer.getState().toggle()
    else onPlay(video)
  }

  const moveWithKeys = (event: KeyboardEvent<HTMLElement>) => {
    const to =
      event.key === "ArrowUp"
        ? index - 1
        : event.key === "ArrowDown"
          ? index + 1
          : index
    if (to === index) return
    event.preventDefault()
    if (to < 0 || (last && to > index)) return
    const row = event.currentTarget.closest("li")
    onMove(index, to)
    requestAnimationFrame(() => row?.scrollIntoView({ block: "nearest" }))
  }

  return (
    <li
      {...selection.itemProps}
      onContextMenu={menu.onContextMenu}
      style={shift ? { transform: `translateY(${shift}px)` } : undefined}
      className={cn(
        "group/reveal relative flex scroll-my-32 items-center gap-2 rounded-xl selectable px-1 [content-visibility:auto] hover:bg-muted/60 sm:gap-3 sm:px-2",
        hideThumbnail ? "h-15" : "h-19",
        current && "bg-muted/60",
        dragging && !dragged && "transition-transform duration-150",
        dragged && "z-10 bg-popover shadow-lg hover:bg-popover"
      )}
    >
      <div className="grid w-7 shrink-0 place-items-center text-xs text-muted-foreground tabular-nums *:col-start-1 *:row-start-1">
        {selection.checkbox ?? (
          <span
            className={cn(
              showHandle &&
                "group-focus-within/reveal:opacity-0 group-hover/reveal:opacity-0 pointer-coarse:opacity-0"
            )}
          >
            {playing ? (
              <span className="music-equalizer" aria-hidden="true">
                <i />
                <i />
                <i />
              </span>
            ) : (
              index + 1
            )}
          </span>
        )}
        {showHandle && (
          <button
            type="button"
            aria-label={t("playlists.reorder", { title })}
            onPointerDown={(event) => onGrab(event, index)}
            onKeyDown={moveWithKeys}
            className={cn(
              "grid h-11 w-7 touch-none place-items-center rounded-md reveal-on-hover focus-ring-sm",
              dragged ? "cursor-grabbing" : "cursor-grab"
            )}
          >
            <DotsSixVerticalIcon className="size-5" />
          </button>
        )}
      </div>

      <Link
        to={watchHref}
        data-selection-link
        onClick={play}
        aria-label={
          playing
            ? t("musicdex.common.pauseLabel", { title })
            : t("musicdex.common.playLabel", { title })
        }
        className={cn(
          "group/play relative shrink-0 overflow-hidden rounded-lg bg-muted focus-ring",
          hideThumbnail
            ? "grid size-9 place-items-center"
            : "aspect-video w-24 sm:w-28",
          video.status === "missing" && "opacity-50"
        )}
      >
        {!hideThumbnail && <VideoThumbnail video={video} sizes="7rem" />}
        {!hideThumbnail && !!video.duration && (
          <span className="absolute right-1 bottom-1 rounded bg-black/75 px-1 text-[11px] leading-4 font-medium text-white tabular-nums">
            {formatDuration(video.duration * 1000)}
          </span>
        )}
        {playable && (
          <span
            className={cn(
              "grid place-items-center [&>svg]:size-5",
              !hideThumbnail &&
                "absolute inset-0 bg-black/50 text-white transition-opacity",
              !hideThumbnail &&
                !current &&
                "opacity-0 group-hover/play:opacity-100 group-focus-visible/play:opacity-100"
            )}
          >
            {playing ? <PauseIcon /> : <PlayIcon />}
          </span>
        )}
      </Link>

      <div className="min-w-0 flex-1 text-[13px]">
        <Link
          to={watchHref}
          data-selection-link
          title={title}
          className={cn(
            "line-clamp-2 text-sm leading-snug font-medium wrap-anywhere outline-none hover:text-brand focus-visible:underline",
            current && "text-brand",
            hideThumbnail && "line-clamp-1"
          )}
        >
          {title}
        </Link>
        <div className="truncate text-muted-foreground">
          <Link
            to={`/channel/${video.channel.id}`}
            className="text-complement outline-none hover:text-foreground focus-visible:underline"
          >
            {channelName(video.channel, preferEnglish)}
          </Link>
          {" • "}
          {video.status === "missing" ? (
            t("playlists.unavailable")
          ) : (
            <VideoTime video={video} />
          )}
        </div>
      </div>

      <div className="flex shrink-0 items-center text-muted-foreground">
        {editable && (
          <Button
            variant="ghost"
            size="icon-sm"
            className="reveal-on-hover max-sm:hidden"
            aria-label={t("playlists.remove")}
            title={t("playlists.remove")}
            onClick={() => onRemove(video)}
          >
            <XIcon />
          </Button>
        )}
        <VideoMenu
          video={video}
          open={menu.open}
          onOpenChange={menu.setOpen}
          className="reveal-on-hover"
        >
          {editable && (
            <>
              {movable && index > 0 && (
                <DropdownMenuItem onClick={() => onMoveToEdge(index, "top")}>
                  <ArrowLineUpIcon className="text-muted-foreground" />
                  {t("playlists.moveTop")}
                </DropdownMenuItem>
              )}
              {movable && !last && (
                <DropdownMenuItem onClick={() => onMoveToEdge(index, "bottom")}>
                  <ArrowLineDownIcon className="text-muted-foreground" />
                  {t("playlists.moveBottom")}
                </DropdownMenuItem>
              )}
              <DropdownMenuItem onClick={() => onRemove(video)}>
                <TrashIcon className="text-muted-foreground" />
                {t("playlists.remove")}
              </DropdownMenuItem>
            </>
          )}
        </VideoMenu>
      </div>
    </li>
  )
}

export const PlaylistRow = memo(PlaylistRowImpl)
