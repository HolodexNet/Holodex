import { useEffect, useMemo, useState, type ReactNode } from "react"
import { Link } from "react-router"
import { cn } from "cn"

import { ChannelAvatar } from "@/components/common/channel-avatar"
import {
  CollaborationSelection,
  useSelectableVideo,
} from "@/components/selection/use-selectable-video"
import { EyeIcon, SquaresFourIcon, VideoCameraIcon } from "@/components/icons"
import { Button } from "@/components/ui/button"
import { useT } from "@/lib/i18n"
import { groupPath } from "@/lib/multiview/presets"
import { toMultiviewVideo } from "@/lib/multiview/stream"
import { formatCount } from "@/lib/time"
import type { Video } from "@/lib/types"
import { channelName, videoThumbnail, videoTitle, watchPath } from "@/lib/video"
import { useSettings } from "@/stores/settings"
import { THUMBNAIL_SIZES, VideoCard, type VideoCardVariant } from "./video-card"

/**
 * Hover previews only while the list sits beside the preview. Stacked below
 * it, a preview of a different height moves the rows under a still pointer,
 * which re-targets the hover and makes the selection oscillate.
 */
function isBesidePreview(row: HTMLElement) {
  const panel = row.closest(".collaboration-perspectives")
  const preview = panel?.previousElementSibling
  if (!panel || !preview) return false
  return (
    panel.getBoundingClientRect().top < preview.getBoundingClientRect().bottom
  )
}

/** One card, with a selectable preview and a direct watch link for every POV. */
export function CollaborationCard({
  videos,
  variant,
  compact,
  discovery,
  renderExtra,
}: {
  videos: Video[]
  variant: VideoCardVariant
  compact: boolean
  discovery: boolean
  renderExtra?: (video: Video) => ReactNode
}) {
  const { t, tc, lang } = useT()
  const preferEnglish = useSettings((s) => s.useEnglishName)
  const hideThumbnail = useSettings((s) => s.hideThumbnail)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const primary = videos.find((video) => video.id === selectedId) ?? videos[0]
  const viewers = videos.reduce(
    (sum, video) => sum + (video.live_viewers ?? 0),
    0
  )
  const multiviewPath = useMemo(() => {
    const streams = videos
      .map(toMultiviewVideo)
      .filter((stream) => stream !== null)
    return streams.length > 1 ? groupPath(streams) : null
  }, [videos])

  // Warm the same thumbnail candidates used by VideoCard for instant previews.
  useEffect(() => {
    if (hideThumbnail || variant === "dense") return
    for (const video of videos) {
      const { src, srcSet } = videoThumbnail(video)
      const thumbnail = new Image()
      thumbnail.referrerPolicy = "no-referrer"
      thumbnail.sizes = THUMBNAIL_SIZES
      if (srcSet) thumbnail.srcset = srcSet
      thumbnail.src = src
    }
  }, [videos, hideThumbnail, variant])

  // In the grid the preview is a bare, ordinary card aligned with its
  // neighbours; only a faint surface behind the list ties the two together.
  const grid = variant === "grid"

  return (
    <div
      className={cn(
        "collaboration-card grid min-w-0 items-start",
        grid ? "gap-x-4 gap-y-2" : "overflow-hidden rounded-xl border bg-card"
      )}
      data-collaboration-size={videos.length}
      data-variant={variant}
    >
      <div className="min-w-0">
        <VideoCard
          video={primary}
          variant={variant}
          compact={compact}
          discovery={discovery}
          embedded={!grid}
        >
          {renderExtra?.(primary)}
        </VideoCard>
      </div>
      <div
        className={cn(
          "collaboration-perspectives @container/perspectives relative min-h-0 min-w-0 overflow-hidden bg-(--collab-surface)",
          // Opaque, so the fade under the button can match it.
          grid
            ? "rounded-xl [--collab-surface:color-mix(in_oklab,var(--muted)_50%,var(--background))]"
            : "[--collab-surface:var(--card)]"
        )}
        role="group"
        aria-label={tc("views.home.collabPerspectives", videos.length)}
      >
        <div className="collaboration-perspectives-content inset-0 flex min-h-0 flex-col">
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-x-2 gap-y-1 px-3 pt-3 pb-2 text-xs">
            <CollaborationSelection videos={videos} />
            <span
              className="flex shrink-0 items-center gap-1.5 font-semibold whitespace-nowrap"
              title={tc("views.home.collabPerspectives", videos.length)}
            >
              <VideoCameraIcon
                className="size-4 shrink-0 text-brand"
                aria-hidden="true"
              />
              {/* Labels appear as the panel widens: perspectives first, then viewers. */}
              <span
                aria-hidden="true"
                className="@min-[12rem]/perspectives:hidden"
              >
                {videos.length}
              </span>
              <span className="sr-only @min-[12rem]/perspectives:not-sr-only">
                {tc("views.home.collabPerspectives", videos.length)}
              </span>
            </span>
            {primary.status === "live" && viewers > 0 && (
              <span className="whitespace-nowrap text-muted-foreground">
                <span
                  aria-hidden="true"
                  className="inline-flex items-center gap-1 @min-[17rem]/perspectives:hidden"
                >
                  <EyeIcon className="size-3.5 shrink-0" />
                  {formatCount(viewers, lang)}
                </span>
                <span className="sr-only @min-[17rem]/perspectives:not-sr-only">
                  {t("views.home.collabViewers", [formatCount(viewers, lang)])}
                </span>
              </span>
            )}
          </div>
          {/* The list runs to the bottom edge, scrolling under the button. */}
          <div className="relative flex min-h-0 flex-1 flex-col">
            <div
              className={cn(
                "collaboration-perspectives-list isolate flex min-h-0 flex-col gap-1 overflow-y-auto overscroll-contain px-1.5",
                multiviewPath ? "scroll-pb-14 pb-12" : "pb-1.5"
              )}
            >
              {videos.map((video) => {
                const name = channelName(video.channel, preferEnglish)
                const selected = primary.id === video.id
                return (
                  <PerspectiveRow
                    key={video.id}
                    video={video}
                    // Move, not enter: scrolling under a still pointer is no intent.
                    onPointerMove={(event) => {
                      if (
                        event.pointerType !== "touch" &&
                        primary.id !== video.id &&
                        isBesidePreview(event.currentTarget)
                      )
                        setSelectedId(video.id)
                    }}
                    onFocusCapture={() => setSelectedId(video.id)}
                    className={cn(
                      "group/card relative flex min-w-0 shrink-0 items-center gap-3 rounded-lg transition-colors motion-reduce:transition-none data-selected:ring-2 data-selected:ring-brand data-selected:ring-inset",
                      variant === "dense" ? "px-1 py-0.5" : "p-2",
                      selected
                        ? "bg-muted"
                        : "focus-within:bg-muted/50 hover:bg-muted/50"
                    )}
                  >
                    {/* Faces, not thumbnails: POVs often share their artwork. */}
                    <button
                      type="button"
                      onClick={() => setSelectedId(video.id)}
                      aria-pressed={selected}
                      aria-label={t("views.home.previewPerspective", [name])}
                      title={t("views.home.previewPerspective", [name])}
                      className={cn(
                        "inline-flex shrink-0 rounded-full focus-ring-sm outline-none",
                        selected &&
                          "ring-2 ring-brand ring-offset-2 ring-offset-muted"
                      )}
                    >
                      <ChannelAvatar
                        channel={video.channel}
                        size={variant === "dense" ? 24 : 36}
                      />
                    </button>
                    <Link
                      data-selection-link
                      to={watchPath(video.id)}
                      aria-label={t("views.home.watchPerspective", [name])}
                      title={videoTitle(video, preferEnglish)}
                      className="min-w-0 flex-1 text-xs leading-snug outline-none hover:text-brand focus-visible:underline"
                    >
                      <span className="block truncate text-[13px] font-medium">
                        {name}
                      </span>
                      {variant !== "dense" && (
                        <span className="mt-0.5 hidden leading-snug text-muted-foreground @min-[12rem]/perspectives:line-clamp-2">
                          {videoTitle(video, preferEnglish)}
                        </span>
                      )}
                    </Link>
                  </PerspectiveRow>
                )
              })}
            </div>
            {multiviewPath && (
              <div className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col bg-linear-to-t from-(--collab-surface) from-40% to-transparent px-1.5 pt-8 pb-1.5">
                <Button
                  variant="secondary"
                  size="sm"
                  nativeButton={false}
                  render={<Link to={multiviewPath} />}
                  title={t(
                    "component.relatedVideo.simulcasts.linkToMultiview.tooltip"
                  )}
                  className="pointer-events-auto"
                >
                  <SquaresFourIcon />
                  {t("component.mainNav.multiview")}
                </Button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

function PerspectiveRow({
  video,
  children,
  onFocusCapture,
  ...props
}: React.ComponentProps<"div"> & { video: Video }) {
  const selection = useSelectableVideo(video)
  return (
    <div
      {...props}
      {...selection.itemProps}
      onFocusCapture={(event) => {
        selection.itemProps.onFocusCapture?.(event)
        onFocusCapture?.(event)
      }}
    >
      {selection.selecting && selection.checkbox}
      {children}
    </div>
  )
}
