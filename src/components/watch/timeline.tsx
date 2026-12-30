import {
  memo,
  useMemo,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from "react"
import { cn } from "cn"

import { useT } from "@/lib/i18n"
import { formatDuration } from "@/lib/time"
import type { VideoSong } from "@/lib/types"
import {
  buildTimeline,
  timelineItemAt,
  timelineStep,
  type TimelineItem,
  type VideoMoment,
} from "@/lib/watch/moments"
import { position, seekTo, useCurrentSong, usePosition } from "./playback"
import { SongArt } from "./song-art"

/** How close to a mark counts as pointing at it. */
const REACH_PX = 8
const LOWEST_BAR = 12
const HIGHEST_BAR = 28

const clock = (seconds: number) => formatDuration(seconds * 1000)

interface Pointed {
  /** The start of the item when pointing right at it, or else the exact spot. */
  seconds: number
  item: TimelineItem | null
}

/**
 * The video from end to end: its songs along the bottom, and above them the
 * moments people left timestamps for, taller where more of them did.
 */
export function Timeline({
  moments,
  songs,
  duration,
}: {
  moments: VideoMoment[]
  songs: VideoSong[]
  duration: number
}) {
  const { t } = useT()
  const now = usePosition()
  const [pointed, setPointed] = useState<Pointed | null>(null)
  const timeline = useMemo(
    () => buildTimeline(moments, songs),
    [moments, songs]
  )

  const locate = (event: PointerEvent<HTMLElement>): Pointed => {
    const box = event.currentTarget.getBoundingClientRect()
    const ratio = (event.clientX - box.left) / box.width
    const seconds = Math.min(Math.max(ratio, 0), 1) * duration
    const reach = (REACH_PX / box.width) * duration
    const item = timelineItemAt(timeline, seconds, reach)
    const near = item && Math.abs(item.time - seconds) <= reach
    return { seconds: near ? item.time : seconds, item }
  }

  const step = (event: KeyboardEvent<HTMLElement>) => {
    const direction =
      event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : null
    if (!direction) return
    event.preventDefault()
    const item = timelineStep(timeline, position(), direction)
    if (!item) return
    setPointed({ seconds: item.time, item })
    seekTo(item.time)
  }

  return (
    <div
      role="slider"
      tabIndex={0}
      aria-label={t("views.watch.timeline")}
      aria-valuemin={0}
      aria-valuemax={Math.round(duration)}
      aria-valuenow={Math.round(now)}
      aria-valuetext={describe({
        seconds: now,
        item: timelineItemAt(timeline, now, 1),
      })}
      className="relative h-12 cursor-pointer touch-pan-y rounded-lg focus-ring select-none"
      onKeyDown={step}
      onBlur={() => setPointed(null)}
      onPointerDown={(event) => {
        if (event.pointerType !== "mouse")
          event.currentTarget.setPointerCapture(event.pointerId)
        setPointed(locate(event))
      }}
      onPointerMove={(event) => setPointed(locate(event))}
      onPointerLeave={() => setPointed(null)}
      onPointerCancel={() => setPointed(null)}
      onPointerUp={(event) => {
        if (event.button === 0) seekTo(locate(event).seconds)
      }}
    >
      <Marks moments={moments} songs={songs} duration={duration} />
      {now > 0 && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-0.5 h-4.5 w-0.5 -translate-x-1/2 rounded-full bg-foreground ring-2 ring-background"
          style={{ left: `${Math.min(now / duration, 1) * 100}%` }}
        />
      )}
      {pointed && <Pointer pointed={pointed} duration={duration} />}
    </div>
  )
}

function describe({ seconds, item }: Pointed): string {
  const label =
    item?.kind === "song"
      ? [item.song.name, item.song.original_artist].filter(Boolean).join(" / ")
      : item?.moment.text
  return [clock(seconds), label].filter(Boolean).join(" ")
}

const Marks = memo(function Marks({
  moments,
  songs,
  duration,
}: {
  moments: VideoMoment[]
  songs: VideoSong[]
  duration: number
}) {
  const singing = useCurrentSong(songs)
  const percent = (seconds: number) => `${(seconds / duration) * 100}%`
  const most = Math.max(2, ...moments.map(({ comments }) => comments.length))
  return (
    <div aria-hidden="true">
      <div className="absolute inset-x-0 bottom-2 h-1.5 rounded-full bg-muted" />
      {songs.map((song, index) => {
        const current = index === singing
        return (
          <span
            key={`${song.start}:${song.name}`}
            className="absolute top-0 bottom-2 min-w-1"
            style={{
              left: percent(song.start),
              // A hair short, so that songs back to back still read as separate.
              width: `calc(${percent(Math.max(0, Math.min(song.end, duration) - song.start))} - 2px)`,
            }}
          >
            <span
              className={cn(
                "absolute inset-0 origin-bottom rounded-t-sm bg-linear-to-t from-primary/80 via-primary/30 to-transparent transition-[opacity,scale] duration-500 ease-out motion-reduce:transition-none",
                current ? "opacity-100" : "scale-y-70 opacity-40"
              )}
            />
            <span
              className={cn(
                "absolute inset-x-0 bottom-0 h-1.5 rounded-full transition-[background-color,box-shadow] duration-500 ease-out motion-reduce:transition-none",
                current
                  ? "bg-primary shadow-[0_0_14px_3px] shadow-primary/60"
                  : "bg-primary/60"
              )}
            />
          </span>
        )
      })}
      {moments.map(({ time, comments }) => {
        const share = (comments.length - 1) / (most - 1)
        return (
          <span
            key={time}
            className={cn(
              "absolute bottom-4.5 w-0.75 -translate-x-1/2 rounded-full",
              share >= 0.5 ? "bg-complement" : "bg-muted-foreground/45"
            )}
            style={{
              left: percent(time),
              height: LOWEST_BAR + share * (HIGHEST_BAR - LOWEST_BAR),
            }}
          />
        )
      })}
    </div>
  )
})

function Pointer({
  pointed: { seconds, item },
  duration,
}: {
  pointed: Pointed
  duration: number
}) {
  const { tc } = useT()
  const left = `${(seconds / duration) * 100}%`
  return (
    <div aria-hidden="true" className="pointer-events-none">
      <span
        className="absolute bottom-0.5 h-11 w-px bg-foreground/40"
        style={{ left }}
      />
      <div
        className="absolute bottom-full z-30 mb-1 flex w-max max-w-[min(20rem,100%)] items-center gap-3 rounded-xl surface-floating px-3 py-2 text-xs shadow-lg"
        // Shifted by its own share, so that it never leaves the timeline.
        style={{ left, transform: `translateX(-${left})` }}
      >
        {item?.kind === "song" && <SongArt song={item.song} />}
        <div className="min-w-0">
          {item?.kind === "song" && (
            <p className="truncate text-sm font-medium">{item.song.name}</p>
          )}
          {item?.kind === "moment" && item.moment.text && (
            <p className="line-clamp-2 text-sm font-medium wrap-anywhere">
              {item.moment.text}
            </p>
          )}
          <p className="truncate text-muted-foreground tabular-nums">
            {[
              clock(seconds),
              item?.kind === "song" && item.song.original_artist,
              item?.kind === "moment" &&
                tc("views.watch.commentCount", item.moment.comments.length),
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
      </div>
    </div>
  )
}
