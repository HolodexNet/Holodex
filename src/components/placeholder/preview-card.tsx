import { useMemo } from "react"

import { VideoCard } from "@/components/video/video-card"
import { useDebounced } from "@/hooks/use-debounced"
import { useT } from "@/lib/i18n"
import { draftVideo, type PlaceholderDraft } from "@/lib/placeholder"
import { TypeIcon } from "./type-picker"

/** The card as the feeds will show it, or its outline until there's a channel. */
export function PreviewCard({ draft }: { draft: PlaceholderDraft }) {
  const { t } = useT()
  // Both can load an image, which half a link has no use for.
  const link = useDebounced(draft.link, 400)
  const thumbnail = useDebounced(draft.thumbnail, 400)
  const { channel } = draft
  const title = draft.title.trim() || t("placeholderForm.untitled")
  const video = useMemo(
    () =>
      channel &&
      draftVideo({ ...draft, title, link, thumbnail }, channel, "preview"),
    [draft, channel, title, link, thumbnail]
  )

  if (video)
    return (
      <div inert>
        <VideoCard video={video} />
      </div>
    )

  return (
    <div aria-hidden="true" className="flex flex-col gap-2.5">
      <div className="flex aspect-video items-center justify-center rounded-xl border border-dashed bg-muted/40 text-muted-foreground [&_svg]:size-8">
        <TypeIcon type={draft.type} />
      </div>
      <div className="flex gap-2.5">
        <span className="mt-0.5 size-9 shrink-0 rounded-full border border-dashed bg-muted/40" />
        <div className="grid min-w-0 flex-1 gap-1">
          <span className="line-clamp-2 text-sm leading-snug font-medium wrap-anywhere">
            {title}
          </span>
          <span className="text-[13px] text-muted-foreground">
            {t("placeholderForm.previewEmpty")}
          </span>
        </div>
      </div>
    </div>
  )
}
