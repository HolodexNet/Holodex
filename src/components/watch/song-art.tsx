import { MusicNoteIcon } from "@/components/icons"
import type { VideoSong } from "@/lib/types"

export function SongArt({ song }: { song: VideoSong }) {
  return (
    <span className="relative grid size-10 shrink-0 place-items-center overflow-hidden rounded-md bg-muted text-muted-foreground">
      {song.art ? (
        <img
          src={song.art}
          alt=""
          loading="lazy"
          decoding="async"
          className="size-full object-cover"
        />
      ) : (
        <MusicNoteIcon className="size-5" />
      )}
    </span>
  )
}
