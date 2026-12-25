/**
 * All decisions of the updater, with no fetch and no R2, so they can be unit
 * tested: what to poll, how API results move videos between states, what is
 * published. index.ts only does the I/O around it.
 */
import type {
  Group,
  LiveChannel,
  LiveData,
  LiveVideo,
} from "../../shared/live.ts"
import type { ApiVideo } from "./youtube.ts"
import type { FeedEntry } from "./rss.ts"

const MIN = 60_000
const HOUR = 60 * MIN
const DAY = 24 * HOUR

/** Feed entries older than this are never looked at. */
export const MAX_ENTRY_AGE = 30 * DAY
/** Ids that ended, vanished or are not ours are not asked about again for this long. */
export const SEEN_TTL = 30 * DAY
export const PENDING_CAP = 500
/** Channels with no upload for this long are polled only once per DORMANT_POLL. */
export const DORMANT_AFTER = 30 * DAY
export const DORMANT_POLL = HOUR
export const PHOTO_MAX_AGE = DAY
/** Window around now in which upcoming streams are published. */
export const PAST_WINDOW = 3 * HOUR
export const FUTURE_WINDOW = 7 * DAY
/** Cron jitter: "next run" checks must not slip a whole interval. */
const DUE_SLACK = MIN

const STATE_VERSION = 2
const FREE_CHAT = /free\s*chat|freechat|フリーチャット|フリチャ/i

export interface TrackedVideo extends LiveVideo {
  /** Placeholder "free chat" frame: tracked, but never published. */
  freeChat?: boolean
}

export interface TrackedEntry {
  video: TrackedVideo
  /** Epoch ms from which the video is due for another videos.list check. */
  nextCheck: number
}

export interface ChannelPoll {
  /** Newest feed entry seen (0 = feed was empty). Drives dormancy. */
  newest: number
  polledAt: number
}

export interface State {
  version: number
  run: number
  /** Index into the channel list of the next feed to poll. */
  cursor: number
  /** When avatars were last attempted. */
  metaCheckedAt: number
  photos: Record<string, string>
  polls: Record<string, ChannelPoll>
  tracked: Record<string, TrackedEntry>
  /** Discovered ids not yet looked up, oldest published first. */
  pending: Array<[id: string, published: number]>
  /** id -> epoch ms until which it is ignored. */
  seen: Record<string, number>
}

export function emptyState(): State {
  return {
    version: STATE_VERSION,
    run: 0,
    cursor: 0,
    metaCheckedAt: 0,
    photos: {},
    polls: {},
    tracked: {},
    pending: [],
    seen: {},
  }
}

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v)

/**
 * Parses the stored state; anything missing, corrupt or from another version
 * starts fresh (the next runs simply rediscover everything). Entries of
 * channels no longer in the list and expired `seen` ids are dropped.
 */
export function loadState(
  text: string | null,
  channelIds: ReadonlySet<string>,
  now: number
): State {
  let s: State
  try {
    const raw: unknown = text ? JSON.parse(text) : null
    if (
      !isObj(raw) ||
      raw.version !== STATE_VERSION ||
      !isObj(raw.photos) ||
      !isObj(raw.polls) ||
      !isObj(raw.tracked) ||
      !isObj(raw.seen) ||
      !Array.isArray(raw.pending)
    ) {
      return emptyState()
    }
    s = raw as unknown as State
  } catch {
    return emptyState()
  }
  s.run = Number(s.run) || 0
  s.cursor = Number(s.cursor) || 0
  s.metaCheckedAt = Number(s.metaCheckedAt) || 0
  for (const id of Object.keys(s.photos)) {
    if (!channelIds.has(id)) delete s.photos[id]
  }
  for (const id of Object.keys(s.polls)) {
    if (!channelIds.has(id)) delete s.polls[id]
  }
  for (const [id, e] of Object.entries(s.tracked)) {
    if (!channelIds.has(e?.video?.channelId)) delete s.tracked[id]
  }
  for (const [id, until] of Object.entries(s.seen)) {
    if (!(until > now)) delete s.seen[id]
  }
  return s
}

export function isFreeChat(title: string): boolean {
  return FREE_CHAT.test(title)
}

// ---- budget -------------------------------------------------------------

/** videos.list calls needed for `due` ids, plus one call of headroom. */
export function estimateVideoCalls(due: number): number {
  return Math.ceil(due / 50) + 1
}

/**
 * How many feeds to read this run: whatever the budget leaves after avatars
 * (`used`) and the estimated videos.list calls. Without an API key nothing is
 * reserved for videos.list.
 */
export function planFeedCount(o: {
  budget: number
  used: number
  dueCount: number
  channelCount: number
  hasKey: boolean
}): number {
  const reserve = o.hasKey ? estimateVideoCalls(o.dueCount) : 0
  const n = o.budget - o.used - reserve
  return Math.max(0, Math.min(o.channelCount, n))
}

/**
 * Avatars are refetched daily, or hourly while some channel has none.
 * `metaCheckedAt` is the last attempt, successful or not.
 */
export function needsPhotoRefresh(
  state: State,
  channelIds: readonly string[],
  now: number
): boolean {
  const age = now - state.metaCheckedAt
  if (age < HOUR) return false
  return age >= PHOTO_MAX_AGE || channelIds.some((id) => !state.photos[id])
}

export function chunk<T>(items: readonly T[], size: number): T[][] {
  const out: T[][] = []
  for (let i = 0; i < items.length; i += size) {
    out.push(items.slice(i, i + size))
  }
  return out
}

// ---- feed rotation ------------------------------------------------------

function isDormantSkip(p: ChannelPoll | undefined, now: number): boolean {
  return (
    !!p && now - p.newest > DORMANT_AFTER && now - p.polledAt < DORMANT_POLL
  )
}

/**
 * Next `max` feeds in rotation from `cursor`. Channels whose newest upload is
 * 30+ days old (likely graduated) are skipped unless an hour has passed since
 * their last poll, so they stop eating the subrequest budget.
 */
export function pickChannels(
  channelIds: readonly string[],
  cursor: number,
  max: number,
  polls: Record<string, ChannelPoll>,
  now: number
): { picked: string[]; cursor: number } {
  const n = channelIds.length
  if (n === 0) return { picked: [], cursor: 0 }
  const start = ((cursor % n) + n) % n
  const picked: string[] = []
  for (let i = 0; i < n; i++) {
    const idx = (start + i) % n
    if (picked.length >= max) return { picked, cursor: idx }
    const id = channelIds[idx]
    if (!isDormantSkip(polls[id], now)) picked.push(id)
  }
  return { picked, cursor: start }
}

/** Records a successful feed read and queues its not yet known videos. */
export function applyFeed(
  state: State,
  channelId: string,
  entries: readonly FeedEntry[],
  now: number
): void {
  let newest = 0
  for (const e of entries) newest = Math.max(newest, e.published)
  state.polls[channelId] = { newest, polledAt: now }

  const known = new Set(state.pending.map((p) => p[0]))
  let added = false
  for (const e of entries) {
    if (now - e.published > MAX_ENTRY_AGE) continue
    if (known.has(e.id) || state.tracked[e.id] || state.seen[e.id] > now) {
      continue
    }
    known.add(e.id)
    state.pending.push([e.id, e.published])
    added = true
  }
  if (!added) return
  state.pending.sort((a, b) => a[1] - b[1])
  if (state.pending.length > PENDING_CAP) {
    state.pending.splice(0, state.pending.length - PENDING_CAP)
  }
}

// ---- video lookups ------------------------------------------------------

function isDue(e: TrackedEntry, now: number): boolean {
  return e.nextCheck <= now + DUE_SLACK
}

/** Ids that want a videos.list lookup: due tracked videos plus pending. */
export function dueCount(state: State, now: number): number {
  let n = state.pending.length
  for (const e of Object.values(state.tracked)) if (isDue(e, now)) n++
  return n
}

/**
 * Ids to look up now, at most `max`: live streams first, then due upcoming
 * ones closest to their start (past or future), then pending newest first.
 * What does not fit stays due or pending for the next run.
 */
export function selectQueue(state: State, now: number, max: number): string[] {
  if (max <= 0) return []
  const live: string[] = []
  const upcoming: TrackedEntry[] = []
  for (const e of Object.values(state.tracked)) {
    if (!isDue(e, now)) continue
    if (e.video.status === "live") live.push(e.video.id)
    else upcoming.push(e)
  }
  const dist = (e: TrackedEntry) =>
    e.video.scheduledAt === undefined
      ? Infinity
      : Math.abs(e.video.scheduledAt - now)
  upcoming.sort((a, b) => dist(a) - dist(b))

  const out = live.slice(0, max)
  for (const e of upcoming) {
    if (out.length >= max) return out
    out.push(e.video.id)
  }
  for (let i = state.pending.length - 1; i >= 0 && out.length < max; i--) {
    out.push(state.pending[i][0])
  }
  return out
}

/**
 * When to look at an upcoming video again, or "drop" once it is a week
 * overdue. Close to the start we look every run; far away rarely.
 */
export function nextUpcomingCheck(
  scheduledAt: number | undefined,
  freeChat: boolean,
  now: number
): number | "drop" {
  if (scheduledAt === undefined) return now + 6 * HOUR
  const delta = scheduledAt - now
  if (delta < -7 * DAY) return "drop"
  if (freeChat) return now + 2 * HOUR
  if (delta < -DAY) return now + 6 * HOUR
  if (delta <= HOUR) return now
  if (delta <= DAY) return now + 15 * MIN
  return now + 2 * HOUR
}

export interface ApplyStats {
  live: number
  upcoming: number
  dropped: number
}

/**
 * Applies the videos.list items answering `queried` ids. Only call it with
 * ids of requests that succeeded: an id absent from `items` means the video
 * was deleted or made private.
 */
export function applyVideoResults(
  state: State,
  queried: readonly string[],
  items: readonly ApiVideo[],
  channelIds: ReadonlySet<string>,
  now: number
): ApplyStats {
  const byId = new Map<string, ApiVideo>()
  for (const it of items) if (it?.id) byId.set(it.id, it)

  const stats: ApplyStats = { live: 0, upcoming: 0, dropped: 0 }
  const forget = (id: string) => {
    delete state.tracked[id]
    state.seen[id] = now + SEEN_TTL
    stats.dropped++
  }

  for (const id of queried) {
    const it = byId.get(id)
    const sn = it?.snippet
    const kind = sn?.liveBroadcastContent
    if (
      !it ||
      !sn?.channelId ||
      !channelIds.has(sn.channelId) ||
      (kind !== "live" && kind !== "upcoming")
    ) {
      forget(id)
      continue
    }

    const d = it.liveStreamingDetails
    const title = sn.title ?? ""
    const scheduledAt = d?.scheduledStartTime
      ? Date.parse(d.scheduledStartTime)
      : NaN
    const video: TrackedVideo = {
      id,
      title,
      channelId: sn.channelId,
      status: kind,
    }
    if (Number.isFinite(scheduledAt)) video.scheduledAt = scheduledAt
    if (isFreeChat(title)) video.freeChat = true

    if (kind === "live") {
      const started = d?.actualStartTime ? Date.parse(d.actualStartTime) : NaN
      video.startedAt = Number.isFinite(started) ? started : now
      const viewers =
        d?.concurrentViewers === undefined ? NaN : Number(d.concurrentViewers)
      if (Number.isFinite(viewers)) video.viewers = viewers
      state.tracked[id] = { video, nextCheck: now }
      stats.live++
      continue
    }

    const next = nextUpcomingCheck(video.scheduledAt, !!video.freeChat, now)
    if (next === "drop") {
      forget(id)
      continue
    }
    state.tracked[id] = { video, nextCheck: next }
    stats.upcoming++
  }

  const done = new Set(queried)
  state.pending = state.pending.filter((p) => !done.has(p[0]))
  return stats
}

/** Whether live.json should be rewritten (see "last successful refresh"). */
export function shouldPublish(due: number, okCalls: number): boolean {
  return due === 0 || okCalls > 0
}

// ---- publishing ---------------------------------------------------------

export function buildLiveData(
  state: State,
  now: number,
  intervalSec: number,
  channels: Readonly<Record<string, { name: string; group: Group }>>
): LiveData {
  const live: TrackedVideo[] = []
  const upcoming: TrackedVideo[] = []
  for (const { video: v } of Object.values(state.tracked)) {
    if (!channels[v.channelId]) continue
    if (v.status === "live") {
      live.push(v)
    } else if (
      !v.freeChat &&
      v.scheduledAt !== undefined &&
      v.scheduledAt >= now - PAST_WINDOW &&
      v.scheduledAt <= now + FUTURE_WINDOW
    ) {
      upcoming.push(v)
    }
  }
  live.sort(
    (a, b) =>
      (b.viewers ?? -1) - (a.viewers ?? -1) ||
      (a.startedAt ?? 0) - (b.startedAt ?? 0)
  )
  upcoming.sort((a, b) => a.scheduledAt! - b.scheduledAt!)

  const out: LiveData["channels"] = {}
  const videos = [...live, ...upcoming].map((v): LiveVideo => {
    if (!out[v.channelId]) {
      const c = channels[v.channelId]
      const ch: LiveChannel = { id: v.channelId, name: c.name, group: c.group }
      const photo = state.photos[v.channelId]
      if (photo) ch.photo = photo
      out[v.channelId] = ch
    }
    // Drop internal flags: only the contract's fields are published.
    const { freeChat: _free, ...pub } = v
    return pub
  })
  return { version: 1, updatedAt: now, intervalSec, channels: out, videos }
}
