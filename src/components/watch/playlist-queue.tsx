import { useRef, type ReactNode } from "react"
import { Link } from "react-router"
import { cn } from "cn"

import { CaretLeftIcon, CaretRightIcon, PlayIcon } from "@/components/icons"
import { Button } from "@/components/ui/button"
import { cardVariants } from "@/components/ui/card"
import { VideoThumbnail } from "@/components/video/video-card"
import { useT } from "@/lib/i18n"
import { playlistWatchPath } from "@/lib/playlists/playback"
import { playlistPath } from "@/lib/playlists/queries"
import { formatDuration } from "@/lib/time"
import type { SavedPlaylist, Video } from "@/lib/types"
import { channelName, videoTitle } from "@/lib/video"
import { useSettings } from "@/stores/settings"
import { useFollowRow } from "./playback"

/** The playlist being watched, which carries on by itself. */
export function PlaylistQueue({
  playlist,
  index,
  previous,
  next,
}: {
  playlist: SavedPlaylist
  /** Of the video on screen, or -1 when it is not in the playlist. */
  index: number
  previous?: Video
  next?: Video
}) {
  const { t } = useT()
  const list = useRef<HTMLOListElement>(null)
  useFollowRow(list, index)
  const { id, name, videos } = playlist

  return (
    <section
      aria-label={name}
      className={cn(cardVariants({ radius: "2xl" }), "overflow-hidden")}
    >
      <div className="flex items-center gap-1 border-b py-2 pr-2 pl-4">
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-sm font-semibold">
            <Link to={playlistPath(id)} className="hover:text-brand">
              {name}
            </Link>
          </h2>
          <p className="text-xs text-muted-foreground tabular-nums">
            {index >= 0 &&
              t("videoEdit.queue.position", {
                index: index + 1,
                total: videos.length,
              })}
          </p>
        </div>
        <Jump
          playlistId={id}
          video={previous}
          label={t("videoEdit.queue.previous")}
        >
          <CaretLeftIcon />
        </Jump>
        <Jump
          playlistId={id}
          video={next}
          label={t("views.multiview.chatTarget.next")}
        >
          <CaretRightIcon />
        </Jump>
      </div>
      <ol ref={list} className="relative max-h-86 overflow-y-auto p-1.5">
        {videos.map((video, position) => (
          <QueueRow
            key={video.id}
            playlistId={id}
            video={video}
            position={position}
            current={position === index}
          />
        ))}
      </ol>
    </section>
  )
}

function Jump({
  playlistId,
  video,
  label,
  children,
}: {
  playlistId: number
  video?: Video
  label: string
  children: ReactNode
}) {
  if (!video)
    return (
      <Button variant="ghost" size="icon-sm" aria-label={label} disabled>
        {children}
      </Button>
    )
  return (
    <Button
      variant="ghost"
      size="icon-sm"
      nativeButton={false}
      aria-label={label}
      title={label}
      render={<Link to={playlistWatchPath(video.id, playlistId)} />}
    >
      {children}
    </Button>
  )
}

function QueueRow({
  playlistId,
  video,
  position,
  current,
}: {
  playlistId: number
  video: Video
  position: number
  current: boolean
}) {
  const { t } = useT()
  const preferEnglish = useSettings((s) => s.useEnglishName)
  const hideThumbnail = useSettings((s) => s.hideThumbnail)
  const title = videoTitle(video, preferEnglish)
  const missing = video.status === "missing"
  return (
    <li className="[contain-intrinsic-size:auto_4rem] [content-visibility:auto]">
      <Link
        to={playlistWatchPath(video.id, playlistId)}
        aria-current={current || undefined}
        title={title}
        className={cn(
          "flex items-center gap-2 rounded-xl p-1.5 pr-3 focus-ring-sm transition-colors",
          current ? "bg-muted" : "hover:bg-muted/60",
          missing && "opacity-60"
        )}
      >
        <span className="grid w-6 shrink-0 place-items-center text-xs text-muted-foreground tabular-nums">
          {current ? <PlayIcon className="size-3 text-brand" /> : position + 1}
        </span>
        {!hideThumbnail && (
          <span className="relative aspect-video w-22 shrink-0 overflow-hidden rounded-lg bg-muted">
            <VideoThumbnail video={video} sizes="5.5rem" />
            {!!video.duration && (
              <span className="absolute right-1 bottom-1 rounded bg-black/75 px-1 text-[11px] leading-4 font-medium text-white tabular-nums">
                {formatDuration(video.duration * 1000)}
              </span>
            )}
          </span>
        )}
        <span className="min-w-0 flex-1">
          <span
            className={cn(
              "line-clamp-2 text-[13px] leading-snug font-medium wrap-anywhere",
              current && "text-brand"
            )}
          >
            {title}
          </span>
          <span className="block truncate text-xs text-muted-foreground">
            {missing
              ? t("playlists.unavailable")
              : channelName(video.channel, preferEnglish)}
          </span>
        </span>
      </Link>
    </li>
  )
}
