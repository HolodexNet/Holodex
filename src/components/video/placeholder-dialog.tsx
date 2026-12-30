import { lazy, Suspense, useRef, useState } from "react"
import { cn } from "cn"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Spinner } from "@/components/ui/spinner"
import type { Video } from "@/lib/types"
import { proxiedThumbnail, videoTitle } from "@/lib/video"
import { useSettings } from "@/stores/settings"
import { VideoTime } from "./video-time"

const PlaceholderDetails = lazy(() =>
  import("./placeholder-details").then((module) => ({
    default: module.PlaceholderDetails,
  }))
)

/**
 * Details of a placeholder: a stream that is announced or happening somewhere
 * Holodex cannot embed (an event, another platform, a not-yet-public frame).
 */
export function PlaceholderDialog({
  video,
  open,
  onOpenChange,
}: {
  video: Video
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const preferEnglish = useSettings((s) => s.useEnglishName)
  const title = useRef<HTMLHeadingElement>(null)
  const [imageFailed, setImageFailed] = useState(false)
  const image =
    video.thumbnail && !imageFailed
      ? proxiedThumbnail(video.thumbnail, "maxres")
      : null

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        // Not the timestamp: focusing it would open its tooltip.
        initialFocus={title}
        // Or the card behind opens its own menu instead of the browser's.
        onContextMenu={(event) => event.stopPropagation()}
        className={cn(
          "max-h-[calc(100dvh-2rem)] grid-cols-[minmax(0,1fr)] overflow-y-auto",
          image ? "sm:max-w-3xl" : "sm:max-w-lg"
        )}
      >
        <DialogHeader>
          <DialogTitle
            ref={title}
            tabIndex={-1}
            className="pr-8 leading-snug outline-none"
          >
            {videoTitle(video, preferEnglish)}
          </DialogTitle>
          <DialogDescription>
            <VideoTime video={video} />
          </DialogDescription>
        </DialogHeader>
        <Suspense
          fallback={
            <div
              className={cn(
                "flex items-center justify-center",
                image ? "aspect-video max-h-[50dvh]" : "h-40"
              )}
            >
              <Spinner />
            </div>
          }
        >
          <PlaceholderDetails
            video={video}
            image={image}
            onImageError={() => setImageFailed(true)}
            onDeleted={() => onOpenChange(false)}
          />
        </Suspense>
      </DialogContent>
    </Dialog>
  )
}
