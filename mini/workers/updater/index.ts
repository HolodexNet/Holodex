/**
 * Cron worker: keeps live.json in R2 current from channel RSS feeds (free)
 * and a few YouTube Data API lookups. Built for Workers Free: at most
 * SUBREQUEST_BUDGET fetches per run, 6 at a time, almost no CPU. All
 * decisions live in plan.ts; this file only does the I/O.
 */
import {
  LIVE_OBJECT_KEY,
  STATE_OBJECT_KEY,
  type LiveObjectMetadata,
} from "../../shared/live.ts"
import { CHANNELS } from "../../shared/channels.ts"
import {
  applyFeed,
  applyVideoResults,
  buildLiveData,
  chunk,
  dueCount,
  loadState,
  needsPhotoRefresh,
  pickChannels,
  planFeedCount,
  selectQueue,
  shouldPublish,
} from "./plan.ts"
import { feedUrl, parseFeed } from "./rss.ts"
import {
  channelsUrl,
  parsePhotos,
  parseVideoItems,
  shouldRotateKey,
  videosUrl,
  type ApiVideo,
} from "./youtube.ts"

export interface Env {
  BUCKET: R2Bucket
  /** Secret. One or more YouTube Data API keys, comma separated. */
  GOOGLE_API_KEY: string
  /** Max external fetches per run (Workers Free allows 50). */
  SUBREQUEST_BUDGET: string
  /** Seconds between cron runs; published so clients can poll in step. */
  INTERVAL_SEC: string
}

/** Workers allow 6 simultaneous open connections. */
const CONCURRENCY = 6

async function pool<T>(
  items: readonly T[],
  fn: (item: T) => Promise<void>,
): Promise<void> {
  let next = 0
  const worker = async () => {
    while (next < items.length) await fn(items[next++])
  }
  await Promise.all(
    Array.from({ length: Math.min(CONCURRENCY, items.length) }, worker),
  )
}

async function run(env: Env, now: number): Promise<void> {
  const budget = Math.max(0, parseInt(env.SUBREQUEST_BUDGET, 10) || 45)
  const intervalSec = parseInt(env.INTERVAL_SEC, 10) || 300
  const keys = (env.GOOGLE_API_KEY ?? "")
    .split(",")
    .map((k) => k.trim())
    .filter(Boolean)
  const channelIds = CHANNELS.map((c) => c.id)
  const channelSet = new Set(channelIds)
  const channelInfo = Object.fromEntries(CHANNELS.map((c) => [c.id, c]))

  const stored = await env.BUCKET.get(STATE_OBJECT_KEY)
  const state = loadState(stored ? await stored.text() : null, channelSet, now)
  state.run++

  let used = 0
  /** Every external fetch goes through here so the budget can never be exceeded. */
  const subfetch = async (
    url: string,
    init?: RequestInit,
  ): Promise<Response | null> => {
    if (used >= budget) return null
    used++
    try {
      return await fetch(url, init)
    } catch (e) {
      console.error("fetch failed", String(e))
      return null
    }
  }

  // Key rotation: start at run mod keys, move on when a key is dead.
  const dead = new Set<number>()
  let keyIdx = keys.length ? state.run % keys.length : 0
  if (!keys.length) console.error("GOOGLE_API_KEY missing: RSS only")
  let apiCalls = 0
  let apiOk = 0
  let videoOk = 0
  /** One API GET with key fallback; null on any failure. */
  const api = async (
    makeUrl: (key: string) => string,
  ): Promise<unknown | null> => {
    for (let tries = 0; tries < keys.length; tries++) {
      while (dead.has(keyIdx) && dead.size < keys.length) {
        keyIdx = (keyIdx + 1) % keys.length
      }
      if (dead.size >= keys.length) return null
      const key = keyIdx
      apiCalls++
      const res = await subfetch(makeUrl(keys[key]))
      if (!res) return null
      if (res.ok) {
        apiOk++
        try {
          return await res.json()
        } catch {
          return null
        }
      }
      const body = await res.text().catch(() => "")
      if (shouldRotateKey(res.status, body)) {
        console.error(`api key #${key} unusable (${res.status}), rotating`)
        dead.add(key)
        continue
      }
      console.error(`api ${res.status}: ${body.slice(0, 200)}`)
      return null
    }
    return null
  }

  // 2. Avatars, at most daily.
  if (keys.length && needsPhotoRefresh(state, channelIds, now)) {
    // Stamped even on failure so a broken call is retried hourly, not per run.
    state.metaCheckedAt = now
    await pool(chunk(channelIds, 50), async (ids) => {
      const json = await api((k) => channelsUrl(ids, k))
      if (json) Object.assign(state.photos, parsePhotos(json))
    })
  }

  // 3-4. Feeds, with whatever budget the video lookups do not need.
  const wanted = planFeedCount({
    budget,
    used,
    dueCount: dueCount(state, now),
    channelCount: channelIds.length,
    hasKey: keys.length > 0,
  })
  const { picked, cursor } = pickChannels(
    channelIds,
    state.cursor,
    wanted,
    state.polls,
    now,
  )
  state.cursor = cursor
  let rssOk = 0
  let rssFailed = 0
  await pool(picked, async (id) => {
    const res = await subfetch(feedUrl(id), { cache: "no-store" })
    if (res?.status === 200) {
      applyFeed(state, id, parseFeed(await res.text()), now)
      rssOk++
    } else {
      await res?.body?.cancel()
      rssFailed++
    }
  })

  // 5-6. Video lookups with what is left.
  const due = dueCount(state, now)
  let live = 0
  let upcoming = 0
  let dropped = 0
  if (keys.length) {
    const queue = selectQueue(state, now, (budget - used) * 50)
    await pool(chunk(queue, 50), async (ids) => {
      const json = await api((k) => videosUrl(ids, k))
      if (!json) return
      videoOk++
      const items: ApiVideo[] = parseVideoItems(json)
      const s = applyVideoResults(state, ids, items, channelSet, now)
      live += s.live
      upcoming += s.upcoming
      dropped += s.dropped
    })
  }

  // 7-8. Publish, unless every lookup failed (keep "last successful refresh").
  const data = buildLiveData(state, now, intervalSec, channelInfo)
  const publish = shouldPublish(due, videoOk)
  if (publish) {
    const meta: LiveObjectMetadata = {
      updatedAt: String(now),
      intervalSec: String(intervalSec),
    }
    await env.BUCKET.put(LIVE_OBJECT_KEY, JSON.stringify(data), {
      httpMetadata: {
        contentType: "application/json; charset=utf-8",
        cacheControl: "public, max-age=60",
      },
      customMetadata: { ...meta },
    })
  } else {
    console.error("no successful lookup: live.json left as is")
  }
  await env.BUCKET.put(STATE_OBJECT_KEY, JSON.stringify(state), {
    httpMetadata: { contentType: "application/json" },
  })

  const nLive = data.videos.filter((v) => v.status === "live").length
  console.log(
    `run ${state.run}: rss ${rssOk} ok/${rssFailed} failed, api ${apiOk}/${apiCalls}, ` +
      `applied ${live} live/${upcoming} upcoming/${dropped} dropped, ` +
      `published ${nLive} live/${data.videos.length - nLive} upcoming` +
      `${publish ? "" : " (skipped)"}, tracked ${Object.keys(state.tracked).length}, ` +
      `pending ${state.pending.length}, subrequests ${used}/${budget}`,
  )
}

export default {
  async scheduled(_controller, env) {
    try {
      await run(env, Date.now())
    } catch (e) {
      console.error("updater run failed", e)
    }
  },
} satisfies ExportedHandler<Env>
