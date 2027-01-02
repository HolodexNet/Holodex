import type { KeyboardEvent, ReactNode } from "react"
import { cn } from "cn"

import { ChannelAvatar } from "@/components/common/channel-avatar"
import {
  ArrowDownIcon,
  ArrowUpIcon,
  CaretLeftIcon,
  CaretRightIcon,
} from "@/components/icons"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import {
  CHANNEL_LANGS,
  channelTitle,
  shortDate,
  splitSuborg,
} from "@/lib/editor/channel-draft"
import type {
  ChannelSort,
  ChannelView,
  EditorChannel,
} from "@/lib/editor/types"
import { formatCount } from "@/lib/time"

/** Columns drop out as the list narrows; header and rows share this. */
const GRID =
  "grid grid-cols-[minmax(0,1fr)_5.25rem] items-center gap-x-4 px-4 @xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_5.25rem] @2xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_5.25rem_4rem] @3xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_5.25rem_4rem_5.5rem]"
const AFFILIATION = "hidden min-w-0 @xl:block"
const VIDEOS = "hidden text-right @2xl:block"
const ADDED = "hidden text-right @3xl:block"

const count = (value: string | number | null) =>
  value === null ? "—" : formatCount(value, "en")

function SortHeader({
  sort,
  current,
  order,
  onSort,
  className,
  children,
}: {
  sort: ChannelSort
  current: ChannelSort
  order: "asc" | "desc"
  onSort: (sort: ChannelSort) => void
  className?: string
  children: ReactNode
}) {
  const active = sort === current
  const Arrow = order === "asc" ? ArrowUpIcon : ArrowDownIcon
  return (
    <span className={className}>
      <button
        type="button"
        onClick={() => onSort(sort)}
        aria-label={`Sort by ${String(children).toLowerCase()}`}
        aria-pressed={active}
        className={cn(
          "inline-flex items-center gap-1 rounded-sm focus-ring hover:text-foreground",
          active && "text-foreground"
        )}
      >
        {children}
        {active && <Arrow className="size-3" />}
      </button>
    </span>
  )
}

function Affiliation({
  channel,
  inOrg,
}: {
  channel: EditorChannel
  /** The list is down to one org, so the group says more than its name. */
  inOrg: boolean
}) {
  if (channel.type === "subber")
    return (
      <span className="truncate text-muted-foreground">
        {CHANNEL_LANGS.find((lang) => lang.value === channel.lang)?.label ??
          channel.lang ??
          "No language"}
      </span>
    )
  if (!channel.org)
    return (
      <Badge
        variant="outline"
        className="border-amber-500/40 text-amber-700 dark:text-amber-400"
      >
        No organization
      </Badge>
    )
  const { code, name } = splitSuborg(channel.suborg ?? "")
  if (inOrg)
    return (
      <span
        className={cn(
          "flex items-baseline gap-2",
          !name && "text-muted-foreground"
        )}
      >
        <span className="w-4 shrink-0 font-mono text-xs whitespace-pre text-muted-foreground">
          {code}
        </span>
        <span className="truncate">{name || "No group"}</span>
      </span>
    )
  return (
    <>
      <span className="block truncate">{channel.org}</span>
      {name && (
        <span className="block truncate text-xs text-muted-foreground">
          {name}
        </span>
      )}
    </>
  )
}

/** Up and down move the focus between rows. */
function onArrows(event: KeyboardEvent<HTMLUListElement>) {
  const step =
    event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : null
  if (step === null) return
  const rows = [...event.currentTarget.querySelectorAll("button")]
  const next =
    rows[rows.indexOf(document.activeElement as HTMLButtonElement) + step]
  if (!next) return
  event.preventDefault()
  next.focus()
}

export function ChannelRows({
  view,
  inOrg,
  channels,
  selected,
  onSelect,
  sort,
  order,
  onSort,
  loading,
  stale,
}: {
  view: ChannelView
  /** Filtered to one organization. */
  inOrg: boolean
  channels: EditorChannel[]
  selected: string | null
  onSelect: (id: string) => void
  sort: ChannelSort
  order: "asc" | "desc"
  onSort: (sort: ChannelSort) => void
  loading: boolean
  /** Showing the previous results while the next ones load. */
  stale: boolean
}) {
  const header = { current: sort, order, onSort }
  return (
    <div className="@container">
      <div
        className={cn(
          GRID,
          "border-b py-2 text-xs font-medium text-muted-foreground"
        )}
      >
        <SortHeader sort="name" {...header}>
          Channel
        </SortHeader>
        {view === "vtuber" ? (
          <SortHeader sort="group" className={AFFILIATION} {...header}>
            {inOrg ? "Group" : "Organization"}
          </SortHeader>
        ) : (
          <span className={AFFILIATION}>
            {view === "subber" ? "Language" : "Organization"}
          </span>
        )}
        <SortHeader sort="subscribers" className="text-right" {...header}>
          Subscribers
        </SortHeader>
        <SortHeader sort="videos" className={VIDEOS} {...header}>
          Videos
        </SortHeader>
        <SortHeader sort="added" className={ADDED} {...header}>
          Added
        </SortHeader>
      </div>
      {loading ? (
        <div role="status" aria-label="Loading channels" className="divide-y">
          {Array.from({ length: 8 }, (_, index) => (
            <div key={index} className="flex items-center gap-3 px-4 py-2.5">
              <Skeleton className="size-10 rounded-full" />
              <div className="grid flex-1 gap-1.5">
                <Skeleton className="h-3.5 w-40" />
                <Skeleton className="h-3 w-56" />
              </div>
              <Skeleton className="h-3.5 w-12" />
            </div>
          ))}
        </div>
      ) : (
        <ul
          onKeyDown={onArrows}
          className={cn("divide-y transition-opacity", stale && "opacity-60")}
        >
          {channels.map((channel) => {
            const title = channelTitle(channel)
            const detail = [
              channel.name !== title && channel.name,
              channel.yt_handle?.[0],
            ].filter(Boolean)
            return (
              <li key={channel.id}>
                <button
                  type="button"
                  aria-current={channel.id === selected || undefined}
                  onClick={() => onSelect(channel.id)}
                  className={cn(
                    GRID,
                    "relative w-full py-2.5 text-left text-sm transition-colors outline-none before:absolute before:inset-y-0 before:left-0 before:w-0.5 hover:bg-muted/50 focus-visible:bg-muted aria-current:bg-primary/8 aria-current:before:bg-primary"
                  )}
                >
                  <span className="flex min-w-0 items-center gap-3">
                    <ChannelAvatar
                      channel={{
                        id: channel.id,
                        name: title,
                        photo: channel.photo ?? undefined,
                      }}
                      size={40}
                      className={cn(channel.inactive && "grayscale")}
                    />
                    <span className="min-w-0">
                      <span className="flex items-center gap-2">
                        <span className="truncate font-medium">{title}</span>
                        {channel.inactive && (
                          <Badge variant="muted">Inactive</Badge>
                        )}
                      </span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {sort === "added" && (
                          <span className="@3xl:hidden">
                            Added {shortDate(channel.created_at)} ·{" "}
                          </span>
                        )}
                        {detail.join(" · ") || channel.id}
                      </span>
                    </span>
                  </span>
                  <span className={AFFILIATION}>
                    <Affiliation channel={channel} inOrg={inOrg} />
                  </span>
                  <span className="text-right tabular-nums">
                    {count(channel.subscriber_count)}
                  </span>
                  <span className={cn(VIDEOS, "tabular-nums")}>
                    {count(channel.video_count)}
                  </span>
                  <span className={cn(ADDED, "text-xs text-muted-foreground")}>
                    {shortDate(channel.created_at)}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

export function Pagination({
  page,
  pageSize,
  total,
  onPage,
}: {
  page: number
  pageSize: number
  total: number
  onPage: (page: number) => void
}) {
  const last = Math.max(Math.ceil(total / pageSize), 1)
  return (
    <div className="flex items-center justify-between gap-4 border-t px-4 py-2">
      <p className="text-xs text-muted-foreground tabular-nums">
        {total
          ? `${((page - 1) * pageSize + 1).toLocaleString("en")}–${Math.min(page * pageSize, total).toLocaleString("en")} of ${total.toLocaleString("en")}`
          : "No channels"}
      </p>
      <div className="flex items-center gap-1">
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Previous page"
          disabled={page <= 1}
          onClick={() => onPage(Math.min(page - 1, last))}
        >
          <CaretLeftIcon />
        </Button>
        <span className="text-xs text-muted-foreground tabular-nums">
          {page} / {last}
        </span>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Next page"
          disabled={page >= last}
          onClick={() => onPage(page + 1)}
        >
          <CaretRightIcon />
        </Button>
      </div>
    </div>
  )
}
