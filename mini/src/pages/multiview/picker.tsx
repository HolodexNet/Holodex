import { useMemo, useState } from "preact/hooks"
import type { Group, LiveVideo } from "../../../shared/live.ts"
import {
  formatClock,
  formatDay,
  formatViewers,
  thumbnailUrl,
} from "../../lib/format.ts"
import { useLiveData } from "../../lib/live.ts"
import { parseSource } from "../../lib/multiview/source.ts"
import type { Stream } from "../../lib/multiview/types.ts"
import { Dialog } from "./dialog.tsx"
import { SearchIcon } from "./icons.tsx"

type Tab = "live" | "upcoming"

interface Branch {
  key: string
  label: string
  groups: readonly Group[]
}

const BRANCHES: readonly Branch[] = [
  { key: "jp", label: "JP", groups: ["jp"] },
  { key: "en", label: "EN", groups: ["en"] },
  { key: "id", label: "ID", groups: ["id"] },
  { key: "devis", label: "DEV_IS", groups: ["devis"] },
  { key: "stars", label: "HOLOSTARS", groups: ["stars", "stars_en"] },
]

/**
 * Chooses something to watch: from the live list, or by pasting a link. When a
 * cell is the target the dialog closes after one pick; otherwise it stays so
 * several videos can be added in a row.
 */
export function Picker({
  targeted,
  inLayout,
  onPick,
  onClose,
}: {
  targeted: boolean
  /** Stream ids already in the layout. */
  inLayout: ReadonlySet<string>
  onPick: (stream: Stream) => void
  onClose: () => void
}) {
  const { data, error, loading, refresh } = useLiveData()
  const [tab, setTab] = useState<Tab>("live")
  const [query, setQuery] = useState("")
  const [branch, setBranch] = useState("all")
  const [link, setLink] = useState("")
  const [linkError, setLinkError] = useState("")

  // A chip only appears when it would show something right now.
  const branches = useMemo(() => {
    const present = new Set(
      Object.values(data?.channels ?? {}).map((channel) => channel.group)
    )
    return BRANCHES.filter((b) => b.groups.some((group) => present.has(group)))
  }, [data])

  const items = useMemo(() => {
    if (!data) return []
    const active = BRANCHES.find((b) => b.key === branch)
    const needle = query.trim().toLowerCase()
    return data.videos.filter((video) => {
      if (video.status !== tab) return false
      const channel = data.channels[video.channelId]
      if (active && !(channel && active.groups.includes(channel.group)))
        return false
      return (
        !needle ||
        video.title.toLowerCase().includes(needle) ||
        (channel?.name ?? "").toLowerCase().includes(needle)
      )
    })
  }, [data, tab, query, branch])

  const counts = useMemo(
    () => ({
      live: data?.videos.filter((v) => v.status === "live").length ?? 0,
      upcoming: data?.videos.filter((v) => v.status === "upcoming").length ?? 0,
    }),
    [data]
  )

  const submitLink = (event: Event) => {
    event.preventDefault()
    const stream = parseSource(link)
    if (!stream) {
      setLinkError(
        "That doesn't look like a YouTube link, video ID or Twitch channel."
      )
      return
    }
    setLinkError("")
    setLink("")
    onPick(stream)
  }

  const timeLabel = (video: LiveVideo) => {
    if (video.status === "live") {
      return video.viewers === undefined
        ? "Live"
        : `${formatViewers(video.viewers)} watching`
    }
    if (!video.scheduledAt) return "Upcoming"
    return `${formatDay(video.scheduledAt)} ${formatClock(video.scheduledAt)}`
  }

  return (
    <Dialog
      title={targeted ? "Choose a video for this cell" : "Add a video"}
      onClose={onClose}
      wide
    >
      <div class="mv-picker">
        <form class="mv-link" onSubmit={submitLink} noValidate>
          <label class="visually-hidden" for="mv-link-input">
            YouTube link, video ID or Twitch channel
          </label>
          <input
            id="mv-link-input"
            class="mv-input"
            type="text"
            inputMode="url"
            autocomplete="off"
            spellcheck={false}
            placeholder="Paste a YouTube link, video ID or Twitch channel"
            value={link}
            aria-invalid={linkError ? true : undefined}
            aria-describedby={linkError ? "mv-link-error" : undefined}
            onInput={(event) => {
              setLink(event.currentTarget.value)
              setLinkError("")
            }}
          />
          <button type="submit" class="mv-btn mv-btn-primary">
            Add
          </button>
        </form>
        {linkError && (
          <p class="mv-error" id="mv-link-error" role="alert">
            {linkError}
          </p>
        )}

        <div class="mv-picker-filters">
          <div class="mv-tabs" role="tablist" aria-label="Stream status">
            {(["live", "upcoming"] as const).map((value) => (
              <button
                key={value}
                type="button"
                role="tab"
                aria-selected={tab === value}
                class={`mv-tab${tab === value ? " is-active" : ""}`}
                onClick={() => setTab(value)}
              >
                {value === "live" ? "Live" : "Upcoming"}
                <span class="mv-count">{counts[value]}</span>
              </button>
            ))}
          </div>
          <label class="mv-search">
            <SearchIcon />
            <span class="visually-hidden">Search title or channel</span>
            <input
              data-autofocus
              type="search"
              class="mv-input"
              placeholder="Search title or channel"
              value={query}
              onInput={(event) => setQuery(event.currentTarget.value)}
            />
          </label>
        </div>

        {branches.length > 0 && (
          <div class="mv-chips" role="group" aria-label="Branch">
            {[{ key: "all", label: "All" }, ...branches].map((b) => (
              <button
                key={b.key}
                type="button"
                class={`mv-chip${branch === b.key ? " is-active" : ""}`}
                aria-pressed={branch === b.key}
                onClick={() => setBranch(b.key)}
              >
                {b.label}
              </button>
            ))}
          </div>
        )}

        <div class="mv-picker-list">
          {!data && loading && <p class="mv-hint">Loading streams...</p>}
          {!data && !loading && error && (
            <p class="mv-hint">
              Couldn't load the stream list ({error}). You can still paste a
              link above.{" "}
              <button
                type="button"
                class="mv-btn mv-btn-text"
                onClick={() => void refresh()}
              >
                Retry
              </button>
            </p>
          )}
          {data && !items.length && (
            <p class="mv-hint">
              {query || branch !== "all"
                ? "Nothing matches that search."
                : tab === "live"
                  ? "Nothing is live right now."
                  : "Nothing is scheduled."}
            </p>
          )}
          <ul>
            {items.map((video) => {
              const channel = data?.channels[video.channelId]
              const added = inLayout.has(video.id)
              return (
                <li key={video.id}>
                  <button
                    type="button"
                    class="mv-item"
                    onClick={() => onPick({ type: "video", videoId: video.id })}
                  >
                    <img
                      class="mv-item-thumb"
                      src={thumbnailUrl(video.id)}
                      alt=""
                      loading="lazy"
                      width="128"
                      height="72"
                    />
                    <span class="mv-item-text">
                      <span class="mv-item-title">{video.title}</span>
                      <span class="mv-item-channel">
                        {channel?.photo && (
                          <img
                            src={channel.photo}
                            alt=""
                            width="18"
                            height="18"
                            loading="lazy"
                          />
                        )}
                        <span>{channel?.name ?? video.channelId}</span>
                      </span>
                    </span>
                    <span class="mv-item-meta">
                      <span class={video.status === "live" ? "is-live" : ""}>
                        {timeLabel(video)}
                      </span>
                      {added && <span class="mv-badge">In layout</span>}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        </div>
      </div>
    </Dialog>
  )
}
