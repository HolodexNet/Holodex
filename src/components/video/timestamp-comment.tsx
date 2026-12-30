import { ArrowSquareOutIcon } from "@/components/icons"
import { useT } from "@/lib/i18n"
import type { VideoComment } from "@/lib/types"
import { youtubeUrl } from "@/lib/video"
import { decodeMessage } from "@/lib/video-edit/setlist"
import { TimestampedText } from "./timestamped-text"

/** A saved YouTube comment, with its timestamps linked into the video. */
export function TimestampComment({
  videoId,
  comment,
  onSeek,
}: {
  videoId: string
  comment: VideoComment
  onSeek?: (seconds: number) => void
}) {
  const { t } = useT()
  return (
    <li className="group/reveal relative border-l-2 border-border py-0.5 pr-6 pl-3">
      <TimestampedText
        text={decodeMessage(comment.message)}
        videoId={videoId}
        onSeek={onSeek}
        className="text-[13px]"
      />
      <a
        href={`${youtubeUrl(videoId)}&lc=${encodeURIComponent(comment.comment_key)}`}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={t("views.settings.redirectModeLabel")}
        title={t("views.settings.redirectModeLabel")}
        className="absolute top-0.5 right-0 text-muted-foreground reveal-on-hover hover:text-foreground"
      >
        <ArrowSquareOutIcon className="size-4" />
      </a>
    </li>
  )
}
