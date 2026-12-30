import assert from "node:assert/strict"
import test from "node:test"
import { tokenizeText } from "../src/lib/timestamps.ts"
import {
  buildMoments,
  buildTimeline,
  timelineItemAt,
  timelineStep,
} from "../src/lib/watch/moments.ts"
import {
  findVideo,
  playlistNeighbours,
  relatedGroups,
} from "../src/lib/watch/related.ts"

const comment = (comment_key, message) => ({ comment_key, message })
const HOUR = 3600

test("text keeps its timestamps and links, and nothing else changes", () => {
  const text =
    "開始 １:０２:03 then 4:05!\nhttps://example.com/a?t=1:30, 12:345 and 1:2"
  const tokens = tokenizeText(text)
  assert.equal(tokens.map((token) => token.text).join(""), text)
  assert.deepEqual(
    tokens.filter((token) => token.kind === "time").map((t) => t.seconds),
    [3723, 245]
  )
  assert.deepEqual(
    tokens.filter((token) => token.kind === "link").map((t) => t.href),
    ["https://example.com/a?t=1:30"]
  )
})

test("a moment counts the people who noticed it, not their timestamps", () => {
  const moments = buildMoments(
    [
      comment("a", "10:00 she falls off the chair\n10:05 and again"),
      comment("b", "10:03 chair"),
      comment("c", "50:00 goodbye"),
    ],
    [],
    HOUR
  )
  assert.deepEqual(
    moments.map((moment) => moment.comments),
    [["a", "b"], ["c"]]
  )
})

test("chapters every few seconds do not run together into one moment", () => {
  const lines = Array.from({ length: 30 }, (_, i) => {
    const seconds = 60 + i * 12
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")} chapter ${i}`
  })
  const moments = buildMoments([comment("a", lines.join("\n"))], [], HOUR)
  assert.ok(moments.length >= 7, `${moments.length} moments`)
})

test("a list of chapters names a moment better than a passing remark", () => {
  const [moment] = buildMoments(
    [
      comment("a", "20:02 LOL!!!"),
      comment("b", "5:00 intro talk\n20:00 boss fight begins\n40:00 ending"),
      comment("c", "20:01 clip this"),
    ],
    [],
    HOUR
  ).filter(({ time }) => time > 1000 && time < 1300)
  assert.equal(moment.text, "boss fight begins")
  assert.equal(moment.comments.length, 3)
})

test("moments leave out songs and anything past the end of the video", () => {
  const comments = [
    comment("a", "10:00 Lemon / Kenshi Yonezu\n30:00 funny story"),
    comment("b", "2:10:00 from another stream"),
  ]
  const moments = buildMoments(comments, [{ start: 605 }], HOUR)
  assert.deepEqual(
    moments.map((moment) => moment.text),
    ["funny story"]
  )
})

const song = (start, end) => ({ name: `song ${start}`, start, end })

test("pointing at the timeline prefers what is near over what is playing", () => {
  const timeline = buildTimeline(
    [{ time: 200, text: "key change", comments: ["a"] }],
    [song(100, 300)]
  )
  assert.equal(timelineItemAt(timeline, 204, 5).kind, "moment")
  assert.equal(timelineItemAt(timeline, 250, 5).kind, "song")
  assert.equal(timelineItemAt(timeline, 400, 5), null)
})

test("stepping back from just after an item goes to the one before", () => {
  const timeline = buildTimeline([], [song(100, 200), song(300, 400)])
  assert.equal(timelineStep(timeline, 301, -1).time, 100)
  assert.equal(timelineStep(timeline, 330, -1).time, 300)
  assert.equal(timelineStep(timeline, 100, 1).time, 300)
  assert.equal(timelineStep(timeline, 300, 1), undefined)
})

const channel = (id) => ({ id, name: id })
const video = (id, extra = {}) => ({
  id,
  type: "stream",
  status: "past",
  channel: channel(`ch-${id}`),
  ...extra,
})

test("related videos follow the viewer's languages and blocks, once each", () => {
  const groups = relatedGroups(
    video("main", {
      simulcasts: [video("sim"), video("blocked")],
      clips: [
        video("old", { lang: "en", available_at: "2024-01-01" }),
        video("new", { lang: "en", available_at: "2024-02-01" }),
        video("foreign", { lang: "es" }),
        video("gone", { lang: "en", status: "missing" }),
        { id: "no-channel", lang: "en" },
      ],
      refers: [video("sim"), video("main")],
    }),
    { clipLangs: ["en"], blockedIds: new Set(["ch-blocked"]) }
  )
  assert.deepEqual(
    groups.map(({ relation, videos }) => [relation, videos.map((v) => v.id)]),
    [
      ["simulcasts", ["sim"]],
      ["clips", ["new", "old"]],
    ]
  )
})

test("a video is found inside whatever shape a page cached it in", () => {
  const target = video("target")
  const holder = video("holder", { clips: [target] })
  for (const data of [
    [target],
    { videos: [target] },
    { pages: [{ items: [video("x", { clips: 3 }), holder] }] },
    { pages: [[target]] },
  ])
    assert.equal(findVideo(data, "target")?.id, "target")
  assert.equal(findVideo({ items: [{ id: "target" }] }, "target"), undefined)
})

test("a playlist carries on past videos that would not play", () => {
  const videos = [
    video("aaaaaaaaaaa"),
    video("b", { status: "missing" }),
    video("ccccccccccc"),
    video("d", { status: "upcoming" }),
    video("e", { type: "placeholder" }),
    video("fffffffffff"),
  ]
  const at = playlistNeighbours(videos, "ccccccccccc")
  assert.equal(at.index, 2)
  assert.equal(at.previous.id, "aaaaaaaaaaa")
  assert.equal(at.next.id, "fffffffffff")
  assert.equal(playlistNeighbours(videos, "fffffffffff").next, undefined)
  assert.equal(playlistNeighbours(videos, "elsewhere").next, undefined)
})
