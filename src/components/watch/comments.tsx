import { useMemo, useState } from "react"

import { Button } from "@/components/ui/button"
import { Chip } from "@/components/ui/chip"
import { TimestampComment } from "@/components/video/timestamp-comment"
import { useT } from "@/lib/i18n"
import { formatDuration } from "@/lib/time"
import { tokenizeText } from "@/lib/timestamps"
import type { VideoComment } from "@/lib/types"
import type { VideoMoment } from "@/lib/watch/moments"
import { seekTo } from "./playback"
import { SectionHeading } from "./section-heading"

const FIRST = 8
const MOST_MOMENTS = 12

const stampCount = (comment: VideoComment) =>
  tokenizeText(comment.message).filter((token) => token.kind === "time").length

/** Saved comments, which all have timestamps, narrowed down by moment. */
export function Comments({
  videoId,
  comments,
  moments,
}: {
  videoId: string
  comments: VideoComment[]
  moments: VideoMoment[]
}) {
  const { t } = useT()
  const [picked, setPicked] = useState<VideoMoment | null>(null)
  const [expanded, setExpanded] = useState(false)

  // Whoever wrote down the most made something close to a table of contents.
  const sorted = useMemo(
    () =>
      comments
        .map((comment) => ({ comment, stamps: stampCount(comment) }))
        .sort((a, b) => b.stamps - a.stamps)
        .map(({ comment }) => comment),
    [comments]
  )
  const popular = useMemo(
    () =>
      moments
        .filter((moment) => moment.comments.length > 1)
        .sort((a, b) => b.comments.length - a.comments.length)
        .slice(0, MOST_MOMENTS),
    [moments]
  )
  const matching = picked
    ? sorted.filter(({ comment_key }) => picked.comments.includes(comment_key))
    : sorted
  const shown = expanded ? matching : matching.slice(0, FIRST)

  return (
    <section>
      <SectionHeading
        title={t("component.watch.Comments.title")}
        count={comments.length}
      />
      {popular.length > 0 && (
        <div className="mb-4 flex flex-wrap gap-1.5">
          <Chip
            size="sm"
            tone={picked ? "muted" : "active"}
            render={<button type="button" aria-pressed={!picked} />}
            onClick={() => setPicked(null)}
          >
            {t("component.watch.Comments.all")}
          </Chip>
          {popular.map((moment) => (
            <Chip
              key={moment.time}
              size="sm"
              tone={picked?.time === moment.time ? "active" : "muted"}
              title={moment.text || undefined}
              render={
                <button
                  type="button"
                  aria-pressed={picked?.time === moment.time}
                />
              }
              onClick={() => setPicked(moment)}
            >
              <span className="font-medium tabular-nums">
                {formatDuration(moment.time * 1000)}
              </span>
              <span className="tabular-nums opacity-70">
                {moment.comments.length}
              </span>
            </Chip>
          ))}
        </div>
      )}
      <ul className="flex flex-col gap-4">
        {shown.map((comment) => (
          <TimestampComment
            key={comment.comment_key}
            videoId={videoId}
            comment={comment}
            onSeek={seekTo}
          />
        ))}
      </ul>
      {shown.length < matching.length && (
        <Button
          variant="ghost"
          size="sm"
          className="mt-3 text-muted-foreground"
          onClick={() => setExpanded(true)}
        >
          {t("views.watch.showAll", { count: matching.length })}
        </Button>
      )}
    </section>
  )
}
