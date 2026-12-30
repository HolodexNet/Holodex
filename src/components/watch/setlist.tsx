import { useRef } from "react"
import { cn } from "cn"
import { toast } from "sonner"

import { QueueIcon } from "@/components/icons"
import { Button } from "@/components/ui/button"
import { useT } from "@/lib/i18n"
import type { Song } from "@/lib/musicdex/types"
import { formatDuration } from "@/lib/time"
import type { Video, VideoSong } from "@/lib/types"
import { useMusicPlayer } from "@/stores/music-player"
import { seekTo, useCurrentSong, useFollowRow, useIsPlaying } from "./playback"
import { SectionHeading } from "./section-heading"
import { SongArt } from "./song-art"

export function Setlist({
  video,
  songs,
}: {
  video: Video
  /** In order of their start. */
  songs: VideoSong[]
}) {
  const { t, tc } = useT()
  const list = useRef<HTMLOListElement>(null)
  const current = useCurrentSong(songs)
  const playing = useIsPlaying()
  useFollowRow(list, current)

  const addToQueue = () => {
    const tracks = songs.flatMap((song): Song[] =>
      song.id
        ? [
            {
              ...song,
              id: song.id,
              video_id: video.id,
              channel_id: video.channel.id,
              channel: video.channel,
            },
          ]
        : []
    )
    useMusicPlayer.getState().queueSongs(tracks)
    toast.success(tc("musicdex.common.addedToQueue", tracks.length))
  }

  return (
    <section>
      <SectionHeading title={tc("videoEdit.songs.count", songs.length)}>
        {songs.some((song) => song.id) && (
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={t("musicdex.common.addToQueue")}
            title={t("musicdex.common.addToQueue")}
            onClick={addToQueue}
          >
            <QueueIcon />
          </Button>
        )}
      </SectionHeading>
      <ol
        ref={list}
        className="relative -mx-2 max-h-100 overflow-y-auto rounded-xl"
      >
        {songs.map((song, index) => (
          <li key={`${song.start}:${song.name}`}>
            <button
              type="button"
              aria-current={index === current || undefined}
              className={cn(
                "flex w-full items-center gap-3 rounded-xl px-2 py-1.5 text-left focus-ring-sm transition-colors ring-inset",
                index === current ? "bg-primary/10" : "hover:bg-muted/60"
              )}
              onClick={() => seekTo(song.start)}
            >
              <SongArt song={song} />
              <span className="min-w-0 flex-1">
                <span
                  className={cn(
                    "block truncate text-sm font-medium",
                    index === current && "text-brand"
                  )}
                >
                  {song.name}
                </span>
                <span className="block truncate text-xs text-muted-foreground">
                  {song.original_artist}
                </span>
              </span>
              {index === current && playing ? (
                <span className="music-equalizer" aria-hidden="true">
                  <i />
                  <i />
                  <i />
                </span>
              ) : (
                <span className="text-xs text-muted-foreground tabular-nums">
                  {formatDuration(song.start * 1000)}
                </span>
              )}
            </button>
          </li>
        ))}
      </ol>
    </section>
  )
}
