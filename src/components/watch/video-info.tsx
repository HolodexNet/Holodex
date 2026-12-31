import { lazy, Suspense, useState, type ReactNode } from "react"
import { Link } from "react-router"
import { cn } from "cn"

import { ChannelActions } from "@/components/common/channel-actions"
import { ChannelAvatar } from "@/components/common/channel-avatar"
import { PencilSimpleIcon, PlusIcon } from "@/components/icons"
import { Card } from "@/components/ui/card"
import { Chip } from "@/components/ui/chip"
import { canQuickEdit } from "@/components/video-edit/quick-edit"
import { TimestampedText } from "@/components/video/timestamped-text"
import { VideoTime } from "@/components/video/video-time"
import { useNowSeconds } from "@/hooks/use-now"
import { useChannel } from "@/lib/channel-queries"
import { useT } from "@/lib/i18n"
import { formatCount, formatDuration } from "@/lib/time"
import type { Video, WireDate } from "@/lib/types"
import { channelName, decodeEntities, videoTitle } from "@/lib/video"
import { editableParts } from "@/lib/video-edit/routes"
import { useAuth } from "@/stores/auth"
import { useSettings } from "@/stores/settings"
import { seekTo } from "./playback"
import { TopicChip } from "./topic-chip"

const EditableTopic = lazy(() =>
  import("./editable-topic").then((module) => ({
    default: module.EditableTopic,
  }))
)
const ParticipantsEditor = lazy(() =>
  import("./participants-editor").then((module) => ({
    default: module.ParticipantsEditor,
  }))
)

/** Participants shown before asking for the rest. */
const FIRST_PARTICIPANTS = 8

export function VideoInfo({
  video,
  actions,
}: {
  video: Video
  actions: ReactNode
}) {
  const { t } = useT()
  const preferEnglish = useSettings((s) => s.useEnglishName)
  const editor = useAuth((state) => canQuickEdit(state.user))
  const parts = editableParts(video)
  const [editing, setEditing] = useState(false)
  // Whatever opens the participants editor is gone while it's open, so the
  // keyboard has to be given back to it afterwards.
  const [edited, setEdited] = useState(false)
  const onEdit =
    editor && parts.mentions
      ? () => {
          setEditing(true)
          setEdited(true)
        }
      : undefined
  return (
    <>
      <header className="space-y-2">
        <h1 className="text-xl leading-snug font-semibold text-pretty wrap-anywhere md:text-2xl">
          {videoTitle(video, preferEnglish)}
        </h1>
        <Facts video={video}>
          {editor && parts.topic ? (
            <Suspense fallback={<TopicChip video={video} />}>
              <EditableTopic video={video} />
            </Suspense>
          ) : (
            <TopicChip video={video} />
          )}
          {onEdit && !editing && !video.mentions?.length && (
            <Chip
              size="sm"
              className="border-dashed text-muted-foreground hover:bg-muted hover:text-foreground"
              render={<button type="button" autoFocus={edited} />}
              onClick={onEdit}
            >
              <PlusIcon className="size-3" />
              {t("videoEdit.mentions.title")}
            </Chip>
          )}
        </Facts>
      </header>
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <Uploader video={video} />
        {actions}
      </div>
      {onEdit && editing ? (
        <Suspense fallback={<Participants video={video} />}>
          <ParticipantsEditor video={video} onDone={() => setEditing(false)} />
        </Suspense>
      ) : (
        <Participants video={video} onEdit={onEdit} autoFocus={edited} />
      )}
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

function Facts({ video, children }: { video: Video; children: ReactNode }) {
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
      <div className="flex flex-wrap items-center gap-2 empty:hidden">
        {children}
      </div>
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

function Participants({
  video,
  onEdit,
  autoFocus,
}: {
  video: Video
  onEdit?: () => void
  /** Moves the keyboard to the edit button. */
  autoFocus?: boolean
}) {
  const { t } = useT()
  const preferEnglish = useSettings((s) => s.useEnglishName)
  const [expanded, setExpanded] = useState(false)
  const mentions = video.mentions ?? []
  if (!mentions.length) return null
  const shown = expanded ? mentions : mentions.slice(0, FIRST_PARTICIPANTS)
  const hidden = mentions.length - shown.length
  return (
    <section>
      <h2 className="mb-2 text-sm font-semibold">
        {t("videoEdit.mentions.title")}
      </h2>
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
        {onEdit && (
          <li>
            <Chip
              tone="muted"
              className="w-8 justify-center px-0 text-muted-foreground hover:bg-accent hover:text-foreground"
              render={<button type="button" autoFocus={autoFocus} />}
              aria-label={t("videoEdit.mentions.edit")}
              title={t("videoEdit.mentions.edit")}
              onClick={onEdit}
            >
              <PencilSimpleIcon className="size-3.5" />
            </Chip>
          </li>
        )}
      </ul>
    </section>
  )
}
