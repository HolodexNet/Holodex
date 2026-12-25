import { useState } from "preact/hooks"
import type { LiveChannel, LiveVideo } from "../../shared/live.ts"
import {
  formatClock,
  formatDuration,
  formatViewers,
  thumbnailUrl,
  youtubeWatchUrl,
} from "../lib/format.ts"
import { CheckIcon, ExternalLinkIcon, PlusIcon } from "./icons.tsx"

const SOON_MS = 5 * 60_000

function Avatar({ channel }: { channel?: LiveChannel }) {
  const [broken, setBroken] = useState(false)
  const name = channel?.name ?? "?"
  if (channel?.photo && !broken) {
    return (
      <img
        class="avatar"
        src={channel.photo}
        alt=""
        width="32"
        height="32"
        loading="lazy"
        referrerpolicy="no-referrer"
        onError={() => setBroken(true)}
      />
    )
  }
  const initials = name
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0])
    .join("")
  return (
    <span class="avatar avatar-fallback" aria-hidden="true">
      {initials}
    </span>
  )
}

function badgeText(video: LiveVideo, now: number): string {
  if (video.status === "live") {
    return video.viewers === undefined
      ? "LIVE"
      : `LIVE  ${formatViewers(video.viewers)}`
  }
  if (!video.scheduledAt) return "Waiting"
  const left = video.scheduledAt - now
  if (left < 0) return "Waiting"
  if (left <= SOON_MS) return "Starting soon"
  return `in ${formatDuration(left)}`
}

function metaText(video: LiveVideo, now: number): string {
  if (video.status === "live") {
    const since = video.startedAt ?? video.scheduledAt
    return since ? `Started ${formatDuration(now - since)} ago` : "Live now"
  }
  return video.scheduledAt
    ? formatClock(video.scheduledAt)
    : "Start time not set"
}

interface VideoCardProps {
  video: LiveVideo
  channel?: LiveChannel
  now: number
  selected: boolean
  onToggle: (id: string) => void
}

export function VideoCard({
  video,
  channel,
  now,
  selected,
  onToggle,
}: VideoCardProps) {
  const watch = `/watch/${video.id}`
  const live = video.status === "live"
  return (
    <article class="vcard" data-selected={selected || undefined}>
      <div class="vcard-thumb">
        <a href={watch} tabIndex={-1} aria-hidden="true">
          <img
            src={thumbnailUrl(video.id)}
            alt=""
            width="320"
            height="180"
            loading="lazy"
            decoding="async"
          />
        </a>
        <span class={live ? "badge badge-live" : "badge"}>
          {badgeText(video, now)}
        </span>
        <div class="vcard-actions">
          <a
            class="icon-button"
            href={youtubeWatchUrl(video.id)}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Open on YouTube: ${video.title}`}
            title="Open on YouTube"
          >
            <ExternalLinkIcon />
          </a>
          <button
            type="button"
            class="icon-button"
            aria-pressed={selected}
            aria-label={`Add to multiview: ${video.title}`}
            title="Add to multiview"
            onClick={() => onToggle(video.id)}
          >
            {selected ? <CheckIcon /> : <PlusIcon />}
          </button>
        </div>
      </div>
      <div class="vcard-body">
        <Avatar key={channel?.photo} channel={channel} />
        <div class="vcard-text">
          <h3 class="vcard-title">
            <a href={watch}>{video.title}</a>
          </h3>
          <p class="vcard-channel">{channel?.name ?? "Unknown channel"}</p>
          <p class="vcard-meta">{metaText(video, now)}</p>
        </div>
      </div>
    </article>
  )
}

/** Same footprint as a card, so the page does not jump when data arrives. */
export function VideoCardSkeleton() {
  return (
    <div class="vcard vcard-skeleton" aria-hidden="true">
      <div class="vcard-thumb" />
      <div class="vcard-body">
        <span class="avatar" />
        <div class="vcard-text">
          <div class="skeleton-line" />
          <div class="skeleton-line short" />
        </div>
      </div>
    </div>
  )
}
