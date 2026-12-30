import { useState } from "react"
import { useNavigate } from "react-router"

import { PageShell } from "@/components/layout/page-shell"
import { PlaceholderDetails } from "@/components/video/placeholder-details"
import { VideoTime } from "@/components/video/video-time"
import type { Video } from "@/lib/types"
import { proxiedThumbnail, videoTitle } from "@/lib/video"
import { useSettings } from "@/stores/settings"

/** For what is announced, or happening somewhere that cannot be embedded. */
export default function PlaceholderWatch({ video }: { video: Video }) {
  const navigate = useNavigate()
  const preferEnglish = useSettings((s) => s.useEnglishName)
  const [imageFailed, setImageFailed] = useState(false)
  return (
    <PageShell width="3xl" className="gap-5 text-sm">
      <header className="space-y-2">
        <h1 className="text-xl leading-snug font-semibold text-pretty wrap-anywhere md:text-2xl">
          {videoTitle(video, preferEnglish)}
        </h1>
        <div className="text-muted-foreground">
          <VideoTime video={video} />
        </div>
      </header>
      <PlaceholderDetails
        video={video}
        image={
          video.thumbnail && !imageFailed
            ? proxiedThumbnail(video.thumbnail, "maxres")
            : null
        }
        onImageError={() => setImageFailed(true)}
        onDeleted={() => void navigate("/")}
      />
    </PageShell>
  )
}
