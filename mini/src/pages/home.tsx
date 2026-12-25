import { useMemo, useState } from "preact/hooks"
import type { LiveVideo } from "../../shared/live.ts"
import { RefreshIcon } from "../components/icons.tsx"
import { SiteHeader } from "../components/site-header.tsx"
import { useNow } from "../components/use-now.ts"
import { VideoCard, VideoCardSkeleton } from "../components/video-card.tsx"
import { formatDuration } from "../lib/format.ts"
import { useLiveData } from "../lib/live.ts"
import "../styles/home.css"
import {
  BRANCHES,
  countByBranch,
  filterByBranch,
  groupByDay,
  type Branch,
} from "./home/model.ts"

const BRANCH_KEY = "mini.home.branch"

function readBranch(): Branch {
  try {
    const saved = localStorage.getItem(BRANCH_KEY)
    return BRANCHES.find((b) => b.id === saved)?.id ?? "all"
  } catch {
    return "all"
  }
}

function saveBranch(branch: Branch) {
  try {
    localStorage.setItem(BRANCH_KEY, branch)
  } catch {
    // Not persisting is fine.
  }
}

const SKELETONS = Array.from({ length: 8 }, (_, i) => i)

export function HomePage() {
  const { data, error, loading, refresh, fetchedAt } = useLiveData()
  const now = useNow()
  const [saved, setSaved] = useState(readBranch)
  const [selected, setSelected] = useState<string[]>([])

  const counts = useMemo(
    () => (data ? countByBranch(data.videos, data.channels) : null),
    [data]
  )
  // A saved branch with no streams right now is hidden, not forgotten: it is
  // only the stored choice that survives until the user picks another chip.
  const branch: Branch = counts && counts[saved] === 0 ? "all" : saved
  const videos = useMemo(
    () => (data ? filterByBranch(data.videos, data.channels, branch) : []),
    [data, branch]
  )
  const live = videos.filter((video) => video.status === "live")
  const upcoming = videos.filter((video) => video.status === "upcoming")
  const days = groupByDay(upcoming, now)
  const branchLabel = BRANCHES.find((b) => b.id === branch)!.label
  const scope = branch === "all" ? "hololive" : branchLabel

  const toggle = (id: string) =>
    setSelected((ids) =>
      ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]
    )
  const pick = (next: Branch) => {
    setSaved(next)
    saveBranch(next)
  }

  const card = (video: LiveVideo) => (
    <li key={video.id}>
      <VideoCard
        video={video}
        channel={data!.channels[video.channelId]}
        now={now}
        selected={selected.includes(video.id)}
        onToggle={toggle}
      />
    </li>
  )

  const age = data ? now - data.updatedAt : 0
  // Judged at fetch time: data aging between 20-minute refreshes is expected,
  // data that was already old when fetched means the updater is behind.
  const stale = !!data && fetchedAt - data.updatedAt > data.intervalSec * 3000

  return (
    <>
      <SiteHeader current="home" />
      <main class="home">
        <div class="toolbar">
          <div class="chips" role="group" aria-label="Filter by branch">
            {BRANCHES.filter(
              (b) => !counts || counts[b.id] > 0 || b.id === "all"
            ).map((b) => (
              <button
                key={b.id}
                type="button"
                class="chip"
                aria-pressed={b.id === branch}
                onClick={() => pick(b.id)}
              >
                {b.label}
                {counts && <span class="chip-count">{counts[b.id]}</span>}
              </button>
            ))}
          </div>
          <div class="freshness">
            {data && (
              <span class={stale ? "stale" : undefined}>
                {age < 60_000
                  ? "Updated just now"
                  : `Updated ${formatDuration(age)} ago`}
                {stale && " (data may be stale)"}
              </span>
            )}
            {data && error && <span class="stale">Refresh failed</span>}
            <button
              type="button"
              class="ghost-button"
              aria-label="Refresh"
              title="Refresh"
              disabled={loading}
              data-busy={loading || undefined}
              onClick={() => void refresh()}
            >
              <RefreshIcon />
            </button>
          </div>
        </div>

        {!data && error && (
          <div class="state" role="alert">
            <p>Couldn't load streams ({error}).</p>
            <button
              type="button"
              class="solid-button"
              onClick={() => void refresh()}
            >
              Try again
            </button>
          </div>
        )}

        {!data && !error && (
          <ul class="grid" aria-busy="true" aria-label="Loading streams">
            {SKELETONS.map((i) => (
              <li key={i}>
                <VideoCardSkeleton />
              </li>
            ))}
          </ul>
        )}

        {data && (
          <>
            <section aria-labelledby="live-heading">
              <h2 id="live-heading" class="section-title">
                Live now <span class="count">{live.length}</span>
              </h2>
              {live.length ? (
                <ul class="grid">{live.map(card)}</ul>
              ) : (
                <p class="empty">No {scope} streams are live right now.</p>
              )}
            </section>
            <section aria-labelledby="upcoming-heading">
              <h2 id="upcoming-heading" class="section-title">
                Upcoming <span class="count">{upcoming.length}</span>
              </h2>
              {days.length ? (
                days.map((day) => (
                  <div key={day.label} class="day">
                    <h3 class="day-title">{day.label}</h3>
                    <ul class="grid">{day.videos.map(card)}</ul>
                  </div>
                ))
              ) : (
                <p class="empty">No upcoming {scope} streams.</p>
              )}
            </section>
          </>
        )}
      </main>

      {selected.length > 0 && (
        <div class="action-bar" role="region" aria-label="Multiview selection">
          <a class="solid-button" href={`/multiview?add=${selected.join(",")}`}>
            Open {selected.length} in multiview
          </a>
          <button
            type="button"
            class="ghost-button"
            onClick={() => setSelected([])}
          >
            Clear
          </button>
        </div>
      )}
    </>
  )
}
