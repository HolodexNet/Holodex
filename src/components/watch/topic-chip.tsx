import { Link } from "react-router"
import { cn } from "cn"

import { TagIcon } from "@/components/icons"
import { Chip } from "@/components/ui/chip"
import { emptySearch, searchHref } from "@/lib/search-query"
import type { Video } from "@/lib/types"
import { topicLabel } from "@/lib/video-edit/suggestions"

/** A video's topic, leading to others with the same one from its org. */
export function TopicChip({
  video,
  topic = video.topic_id,
  className,
}: {
  video: Video
  topic?: string | null
  className?: string
}) {
  if (!topic) return null
  const { org } = video.channel
  return (
    <Chip
      size="sm"
      tone="muted"
      className={cn("text-foreground capitalize hover:bg-accent", className)}
      render={
        <Link
          to={searchHref({
            ...emptySearch(),
            topics: [topic],
            orgs: org ? [org] : [],
          })}
        />
      }
    >
      <TagIcon className="size-3.5 text-muted-foreground" />
      {topicLabel(topic)}
    </Chip>
  )
}
