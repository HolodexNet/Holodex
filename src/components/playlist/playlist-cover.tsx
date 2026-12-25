import { useState } from "react"
import { cn } from "cn"

import { PlaylistIcon } from "@/components/icons"
import { isYoutubeId } from "@/lib/multiview/stream"
import { useSettings } from "@/stores/settings"

function CoverImage({ id }: { id: string }) {
  const [failed, setFailed] = useState(false)
  if (failed) return <span className="bg-muted" />
  return (
    <img
      src={`https://i.ytimg.com/vi/${id}/mqdefault.jpg`}
      alt=""
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      onLoad={({ currentTarget: image }) => {
        // YouTube answers for a missing thumbnail with a 120x90 stub image.
        if (image.naturalWidth === 120) setFailed(true)
      }}
      className="size-full object-cover"
    />
  )
}

/** The first four videos of a playlist, or just the first if there are fewer. */
export function PlaylistCover({
  videoIds,
  className,
}: {
  videoIds: readonly string[]
  className?: string
}) {
  const hideThumbnail = useSettings((s) => s.hideThumbnail)
  const ids = hideThumbnail ? [] : videoIds.filter(isYoutubeId)
  const shown = ids.slice(0, ids.length >= 4 ? 4 : 1)
  return (
    <div
      className={cn(
        "grid aspect-video shrink-0 overflow-hidden rounded-xl bg-muted",
        shown.length === 4 && "grid-cols-2 grid-rows-2 gap-px",
        className
      )}
    >
      {shown.length ? (
        shown.map((id) => <CoverImage key={id} id={id} />)
      ) : (
        <PlaylistIcon className="size-8 place-self-center text-muted-foreground" />
      )}
    </div>
  )
}
