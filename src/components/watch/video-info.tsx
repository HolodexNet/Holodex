import { useState, type ReactNode } from "react"
import { Link } from "react-router"
import { cn } from "cn"

import { ChannelActions } from "@/components/common/channel-actions"
import { ChannelAvatar } from "@/components/common/channel-avatar"
import { TagIcon } from "@/components/icons"
import { Card } from "@/components/ui/card"
import { Chip } from "@/components/ui/chip"
import { QuickEditButton } from "@/components/video-edit/quick-edit"
import { TimestampedText } from "@/components/video/timestamped-text"
import { VideoTime } from "@/components/video/video-time"
import { useNowSeconds } from "@/hooks/use-now"
import { useChannel } from "@/lib/channel-queries"
import { useT } from "@/lib/i18n"
import { emptySearch, searchHref } from "@/lib/search-query"
import { formatCount, formatDuration } from "@/lib/time"
import type { Video, WireDate } from "@/lib/types"
import { channelName, decodeEntities, videoTitle } from "@/lib/video"
import { topicLabel } from "@/lib/video-edit/suggestions"
import { useSettings } from "@/stores/settings"
import { seekTo } from "./playback"

/** Participants shown before asking for the rest. */
const FIRST_PARTICIPANTS = 8

export function VideoInfo({
  video,
  actions,
}: {
  video: Video
  actions: ReactNode
}) {
  const preferEnglish = useSettings((s) => s.useEnglishName)
  return (
    <>
      <header className="space-y-2">
        <h1 className="text-xl leading-snug font-semibold text-pretty wrap-anywhere md:text-2xl">
          {videoTitle(video, preferEnglish)}
        </h1>
        <Facts video={video} />
      </header>
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <Uploader video={video} />
        {actions}
      </div>
      <Participants video={video} />
      {video.description && (
        <Card padding="md" className="text-sm leading-relaxed">
          <TimestampedText
            text={decodeEntities(video.description)}
            videoId={video.id}
            onSeek={seekTo}
          />
        </Card>
      )}
    </>
  )
}

function OnAirFor({ start }: { start: WireDate }) {
  const { t } = useT()
  const now = useNowSeconds()
  return t("component.watch.streamingFor", [
    formatDuration(Math.max(0, now - new Date(start).getTime())),
  ])
}

/** The number watching, and how it moved since the last time it was checked. */
function Viewers({ count }: { count: number }) {
  const { t, lang } = useT()
  const [seen, setSeen] = useState({ count, change: 0 })
  if (seen.count !== count) setSeen({ count, change: count - seen.count })
  const { change } = seen
  return (
    <span className="tabular-nums">
      {t("component.videoCard.watching", [formatCount(count, lang)])}
      {change !== 0 && (
        <span
          className={cn(
            "ml-1.5",
            change > 0
              ? "text-emerald-600 dark:text-emerald-400"
              : "text-destructive"
          )}
        >
          {change > 0 ? "+" : "−"}
          {formatCount(Math.abs(change), lang)}
        </span>
      )}
    </span>
  )
}

function Facts({ video }: { video: Video }) {
  const { topic_id: topic, channel } = video
  const live = video.status === "live"
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-muted-foreground">
      {live && video.start_actual ? (
        <span className="flex items-center gap-2 font-medium text-live tabular-nums">
          <span aria-hidden="true" className="size-2 rounded-full bg-live" />
          <OnAirFor start={video.start_actual} />
        </span>
      ) : (
        <VideoTime video={video} />
      )}
      {live && !!video.live_viewers && (
        <Viewers count={Number(video.live_viewers)} />
      )}
      {video.status === "past" && !!video.duration && (
        <span className="tabular-nums">
          {formatDuration(video.duration * 1000)}
        </span>
      )}
      {topic && (
        <Chip
          size="sm"
          tone="muted"
          className="text-foreground capitalize hover:bg-accent"
          render={
            <Link
              to={searchHref({
                ...emptySearch(),
                topics: [topic],
                orgs: channel.org ? [channel.org] : [],
              })}
            />
          }
        >
          <TagIcon className="size-3.5 text-muted-foreground" />
          {topicLabel(topic)}
        </Chip>
      )}
    </div>
  )
}

function Uploader({ video }: { video: Video }) {
  const { t, lang } = useT()
  const preferEnglish = useSettings((s) => s.useEnglishName)
  const details = useChannel(video.channel.id).data
  const channel = details ?? video.channel
  const subscribers = Number(details?.subscriber_count)
  const path = `/channel/${video.channel.id}`
  return (
    <div className="flex min-w-0 items-center gap-3">
      <Link to={path} tabIndex={-1} aria-hidden="true" className="flex">
        <ChannelAvatar channel={channel} size={48} />
      </Link>
      <div className="min-w-0">
        <Link
          to={path}
          className="block truncate rounded-sm font-medium focus-ring-sm hover:text-brand"
        >
          {channelName(channel, preferEnglish)}
        </Link>
        <p className="truncate text-xs text-muted-foreground">
          {[
            channel.org,
            subscribers > 0 &&
              t("component.channelInfo.subscriberCount", {
                n: formatCount(subscribers, lang),
              }),
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
      </div>
      <div className="ml-2 shrink-0">
        <ChannelActions channel={channel} compact />
      </div>
    </div>
  )
}

function Participants({ video }: { video: Video }) {
  const { t } = useT()
  const preferEnglish = useSettings((s) => s.useEnglishName)
  const [expanded, setExpanded] = useState(false)
  const mentions = video.mentions ?? []
  if (!mentions.length) return null
  const shown = expanded ? mentions : mentions.slice(0, FIRST_PARTICIPANTS)
  const hidden = mentions.length - shown.length
  return (
    <section>
      <div className="mb-2 flex items-center gap-1">
        <h2 className="text-sm font-semibold">
          {t("videoEdit.mentions.title")}
        </h2>
        <QuickEditButton video={video} />
      </div>
      <ul className="flex flex-wrap gap-2">
        {shown.map((channel) => (
          <li key={channel.id} className="min-w-0">
            <Chip
              tone="card"
              avatar
              render={<Link to={`/channel/${channel.id}`} />}
            >
              <ChannelAvatar channel={channel} size={24} />
              <span className="truncate">
                {channelName(channel, preferEnglish)}
              </span>
            </Chip>
          </li>
        ))}
        {hidden > 0 && (
          <li>
            <Chip
              tone="muted"
              className="tabular-nums hover:bg-accent"
              render={<button type="button" />}
              onClick={() => setExpanded(true)}
            >
              +{hidden}
            </Chip>
          </li>
        )}
      </ul>
    </section>
  )
}
