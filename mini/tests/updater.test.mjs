import assert from "node:assert/strict"
import test from "node:test"
import {
  PENDING_CAP,
  applyFeed,
  applyVideoResults,
  buildLiveData,
  emptyState,
  loadState,
  needsPhotoRefresh,
  nextUpcomingCheck,
  pickChannels,
  planFeedCount,
  selectQueue,
  shouldPublish,
} from "../workers/updater/plan.ts"
import { parseFeed } from "../workers/updater/rss.ts"
import { shouldRotateKey } from "../workers/updater/youtube.ts"

const MIN = 60_000
const HOUR = 60 * MIN
const DAY = 24 * HOUR
const NOW = Date.parse("2026-12-18T12:00:00Z")
const vid = (n) => String(n).padStart(11, "v")
const CH = new Set(["UCa", "UCb"])
const ids = (pending) => pending.map((p) => p[0])

test("parseFeed reads id and published per entry, skipping bad dates", () => {
  const xml = `<?xml version="1.0"?><feed xmlns:yt="x"><title>Chan</title>
<published>2020-01-01T00:00:00+00:00</published>
<entry><id>yt:video:aaaaaaaaaaa</id><yt:videoId>aaaaaaaaaaa</yt:videoId>
<yt:channelId>UCa</yt:channelId><title>One &amp; two</title>
<published>2026-12-17T09:30:00+00:00</published><updated>2026-12-18T00:00:00+00:00</updated></entry>
<entry><yt:videoId>bbbbbbbbbb-</yt:videoId><title>Two</title>
<published>not a date</published></entry>
<entry><yt:videoId>ccccccccccc</yt:videoId><published>2026-12-10T00:00:00+00:00</published></entry>
</feed>`
  assert.deepEqual(parseFeed(xml), [
    { id: "aaaaaaaaaaa", published: Date.parse("2026-12-17T09:30:00Z") },
    { id: "ccccccccccc", published: Date.parse("2026-12-10T00:00:00Z") },
  ])
})

test("planFeedCount leaves room for the due video lookups", () => {
  const base = { budget: 45, used: 0, channelCount: 84, hasKey: true }
  // 120 due ids = 3 calls + 1 headroom, so 41 feeds.
  assert.equal(planFeedCount({ ...base, dueCount: 120 }), 41)
  // Avatars already used 2 calls.
  assert.equal(planFeedCount({ ...base, used: 2, dueCount: 0 }), 42)
  // Never more than there are channels, never negative.
  assert.equal(planFeedCount({ ...base, budget: 500, dueCount: 0 }), 84)
  assert.equal(planFeedCount({ ...base, dueCount: 5000 }), 0)
  // No key: nothing reserved for videos.list.
  assert.equal(planFeedCount({ ...base, hasKey: false, dueCount: 120 }), 45)
})

test("pickChannels rotates, wraps and parks dormant channels", () => {
  const all = ["a", "b", "c", "d", "e"]
  assert.deepEqual(pickChannels(all, 3, 3, {}, NOW), {
    picked: ["d", "e", "a"],
    cursor: 1,
  })

  const polls = {
    // silent 40 days, polled 10 min ago: skipped
    b: { newest: NOW - 40 * DAY, polledAt: NOW - 10 * MIN },
    // silent 40 days, polled 2 h ago: due again
    c: { newest: NOW - 40 * DAY, polledAt: NOW - 2 * HOUR },
    // active: never skipped
    d: { newest: NOW - DAY, polledAt: NOW - MIN },
  }
  assert.deepEqual(pickChannels(all, 0, 3, polls, NOW), {
    picked: ["a", "c", "d"],
    cursor: 4,
  })
  // Asking for more than exists scans everything once and keeps the cursor.
  const r = pickChannels(all, 2, 99, polls, NOW)
  assert.deepEqual(r.picked, ["c", "d", "e", "a"])
  assert.equal(r.cursor, 2)
})

test("applyFeed queues only new, recent, unknown ids, oldest first", () => {
  const s = emptyState()
  s.seen[vid(1)] = NOW + DAY
  s.seen[vid(2)] = NOW - DAY // expired entry does not block
  s.tracked[vid(3)] = { video: { id: vid(3), channelId: "UCa" }, nextCheck: 0 }
  s.pending.push([vid(4), NOW - 5 * DAY])
  applyFeed(
    s,
    "UCa",
    [
      { id: vid(1), published: NOW - HOUR },
      { id: vid(2), published: NOW - 3 * DAY },
      { id: vid(3), published: NOW - HOUR },
      { id: vid(4), published: NOW - 5 * DAY },
      { id: vid(5), published: NOW - HOUR },
      { id: vid(6), published: NOW - 31 * DAY },
    ],
    NOW,
  )
  assert.deepEqual(ids(s.pending), [vid(4), vid(2), vid(5)])
  assert.equal(s.polls.UCa.newest, NOW - HOUR)
})

test("pending is capped by dropping the oldest published", () => {
  const s = emptyState()
  const entries = []
  for (let i = 0; i < PENDING_CAP + 20; i++) {
    entries.push({ id: vid(i), published: NOW - (PENDING_CAP + 20 - i) * MIN })
  }
  applyFeed(s, "UCa", entries, NOW)
  assert.equal(s.pending.length, PENDING_CAP)
  assert.equal(s.pending[0][0], vid(20))
  assert.equal(s.pending.at(-1)[0], vid(PENDING_CAP + 19))
})

test("nextUpcomingCheck follows the cadence rules", () => {
  const at = (delta, free = false) => nextUpcomingCheck(NOW + delta, free, NOW)
  assert.equal(at(30 * MIN), NOW)
  assert.equal(at(-5 * HOUR), NOW) // overdue <= 24h: keep looking
  assert.equal(at(5 * HOUR), NOW + 15 * MIN)
  assert.equal(at(3 * DAY), NOW + 2 * HOUR)
  assert.equal(at(-30 * HOUR), NOW + 6 * HOUR)
  assert.equal(at(30 * MIN, true), NOW + 2 * HOUR) // free chat is lazy
  assert.equal(at(-8 * DAY), "drop")
  assert.equal(at(-8 * DAY, true), "drop")
  assert.equal(nextUpcomingCheck(undefined, false, NOW), NOW + 6 * HOUR)
})

const apiVid = (id, kind, extra = {}, channelId = "UCa", title = "t") => ({
  id,
  snippet: { channelId, title, liveBroadcastContent: kind },
  liveStreamingDetails: extra,
})

test("applyVideoResults moves videos between states", () => {
  const s = emptyState()
  s.pending = [1, 2, 3, 4, 5, 6, 7, 9].map((n) => [vid(n), 1])
  s.tracked[vid(8)] = {
    video: { id: vid(8), channelId: "UCa", status: "live" },
    nextCheck: 0,
  }
  const soon = new Date(NOW + 30 * MIN).toISOString()
  const stats = applyVideoResults(
    s,
    [1, 2, 3, 4, 5, 6, 8].map(vid),
    [
      apiVid(vid(1), "live", {
        actualStartTime: "2026-12-18T11:00:00Z",
        concurrentViewers: "1234",
      }),
      apiVid(vid(2), "upcoming", { scheduledStartTime: soon }),
      apiVid(
        vid(3),
        "upcoming",
        { scheduledStartTime: soon },
        "UCa",
        "【Free Chat】 room",
      ),
      apiVid(vid(4), "none"),
      apiVid(vid(5), "live", {}, "UCother"),
      apiVid(vid(6), "upcoming", {
        scheduledStartTime: new Date(NOW - 8 * DAY).toISOString(),
      }),
      // vid(8) is missing from the response: deleted or private
    ],
    CH,
    NOW,
  )
  assert.deepEqual(stats, { live: 1, upcoming: 2, dropped: 4 })

  const t = s.tracked
  assert.equal(t[vid(1)].video.status, "live")
  assert.equal(t[vid(1)].video.viewers, 1234)
  assert.equal(t[vid(1)].video.startedAt, Date.parse("2026-12-18T11:00:00Z"))
  assert.equal(t[vid(1)].nextCheck, NOW)
  assert.equal(t[vid(2)].video.scheduledAt, NOW + 30 * MIN)
  assert.equal(t[vid(2)].nextCheck, NOW)
  assert.equal(t[vid(3)].video.freeChat, true)
  assert.equal(t[vid(3)].nextCheck, NOW + 2 * HOUR)
  for (const n of [4, 5, 6, 8]) {
    assert.equal(t[vid(n)], undefined)
    assert.equal(s.seen[vid(n)], NOW + 30 * DAY)
  }
  // Looked-up ids leave pending; the ones not asked about stay.
  assert.deepEqual(ids(s.pending), [vid(7), vid(9)])
})

test("a live stream without a viewer count publishes without viewers", () => {
  const s = emptyState()
  applyVideoResults(s, [vid(1)], [apiVid(vid(1), "live")], CH, NOW)
  assert.equal("viewers" in s.tracked[vid(1)].video, false)
  assert.equal(s.tracked[vid(1)].video.startedAt, NOW)
})

test("selectQueue: live, then upcoming nearest its start, then newest pending", () => {
  const s = emptyState()
  const track = (n, status, scheduledAt, nextCheck = NOW) => {
    s.tracked[vid(n)] = {
      video: { id: vid(n), channelId: "UCa", status, scheduledAt },
      nextCheck,
    }
  }
  track(1, "upcoming", NOW + 10 * HOUR)
  track(2, "live")
  track(3, "upcoming", NOW - 2 * HOUR)
  track(4, "upcoming", NOW + HOUR)
  track(5, "upcoming", NOW + 50 * HOUR, NOW + 2 * HOUR) // not due yet
  s.pending = [
    [vid(7), 100],
    [vid(8), 200],
  ]
  assert.deepEqual(
    selectQueue(s, NOW, 99),
    [2, 4, 3, 1, 8, 7].map(vid),
  )
  assert.deepEqual(selectQueue(s, NOW, 3), [2, 4, 3].map(vid))
})

test("buildLiveData filters, sorts and trims to the public contract", () => {
  const s = emptyState()
  s.photos.UCa = "https://img/a"
  const add = (n, video) => {
    s.tracked[vid(n)] = {
      video: { id: vid(n), title: "t", channelId: "UCa", ...video },
      nextCheck: NOW,
    }
  }
  add(1, { status: "live", viewers: 10, startedAt: NOW - HOUR })
  add(2, { status: "live", viewers: 500, startedAt: NOW - HOUR })
  add(3, { status: "live", startedAt: NOW - HOUR }) // viewers hidden: last
  add(4, { status: "upcoming", scheduledAt: NOW + 5 * HOUR })
  add(5, { status: "upcoming", scheduledAt: NOW + HOUR })
  add(6, { status: "upcoming", scheduledAt: NOW + HOUR, freeChat: true })
  add(7, { status: "upcoming", scheduledAt: NOW + 8 * DAY })
  add(8, { status: "upcoming", scheduledAt: NOW - 4 * HOUR })
  add(9, { status: "upcoming", scheduledAt: NOW - 2 * HOUR })
  add(10, { status: "upcoming" }) // no start time
  s.tracked[vid(11)] = {
    video: { id: vid(11), title: "t", channelId: "UCb", status: "live" },
    nextCheck: NOW,
  }

  const data = buildLiveData(s, NOW, 300, {
    UCa: { name: "A", group: "jp" },
  })
  assert.deepEqual(
    data.videos.map((v) => v.id),
    [2, 1, 3, 9, 5, 4].map(vid),
  )
  assert.deepEqual(data.channels, {
    UCa: { id: "UCa", name: "A", group: "jp", photo: "https://img/a" },
  })
  assert.equal(data.version, 1)
  assert.equal(data.updatedAt, NOW)
  assert.equal(data.intervalSec, 300)
  assert.equal(JSON.stringify(data).includes("freeChat"), false)
})

test("shouldPublish skips only when lookups were due and all failed", () => {
  assert.equal(shouldPublish(0, 0), true)
  assert.equal(shouldPublish(10, 0), false)
  assert.equal(shouldPublish(10, 1), true)
})

test("loadState starts fresh on bad input and prunes stale entries", () => {
  const known = new Set(["UCa"])
  assert.deepEqual(loadState(null, known, NOW), emptyState())
  assert.deepEqual(loadState("{oops", known, NOW), emptyState())
  const old = JSON.stringify({ ...emptyState(), version: 1 })
  assert.deepEqual(loadState(old, known, NOW), emptyState())

  const s = emptyState()
  s.photos = { UCa: "x", UCgone: "y" }
  s.polls = { UCgone: { newest: 1, polledAt: 1 } }
  s.tracked[vid(1)] = { video: { id: vid(1), channelId: "UCgone" }, nextCheck: 0 }
  s.tracked[vid(2)] = { video: { id: vid(2), channelId: "UCa" }, nextCheck: 0 }
  s.seen = { old: NOW - 1, fresh: NOW + 1 }
  const loaded = loadState(JSON.stringify(s), known, NOW)
  assert.deepEqual(Object.keys(loaded.photos), ["UCa"])
  assert.deepEqual(loaded.polls, {})
  assert.deepEqual(Object.keys(loaded.tracked), [vid(2)])
  assert.deepEqual(Object.keys(loaded.seen), ["fresh"])
})

test("needsPhotoRefresh: daily, or hourly while an avatar is missing", () => {
  const s = emptyState()
  s.photos = { a: "x" }
  s.metaCheckedAt = NOW - 30 * MIN
  assert.equal(needsPhotoRefresh(s, ["a", "b"], NOW), false)
  s.metaCheckedAt = NOW - 2 * HOUR
  assert.equal(needsPhotoRefresh(s, ["a", "b"], NOW), true)
  assert.equal(needsPhotoRefresh(s, ["a"], NOW), false)
  s.metaCheckedAt = NOW - 25 * HOUR
  assert.equal(needsPhotoRefresh(s, ["a"], NOW), true)
})

test("shouldRotateKey only for quota or key problems", () => {
  const quota = '{"error":{"errors":[{"reason":"quotaExceeded"}]}}'
  const badKey = '{"error":{"message":"API key not valid. Please pass a valid API key."}}'
  assert.equal(shouldRotateKey(403, quota), true)
  assert.equal(shouldRotateKey(400, badKey), true)
  assert.equal(shouldRotateKey(403, '{"error":{"errors":[{"reason":"forbidden"}]}}'), false)
  assert.equal(shouldRotateKey(500, quota), false)
})
