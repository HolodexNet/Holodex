import assert from "node:assert/strict"
import test from "node:test"
import { csvFileName, playlistCsv } from "../src/lib/playlists/csv.ts"
import { applyEdit, sortVideos } from "../src/lib/playlists/edits.ts"
import { createPlaylistWriter } from "../src/lib/playlists/writer.ts"

const video = (id, extra) => ({
  id,
  title: `Title ${id}`,
  type: "stream",
  status: "past",
  channel: { id: "ch", name: "Channel" },
  ...extra,
})
const videos = (ids) => [...ids].map((id) => video(id))
const idsOf = (content) => content.videos.map((item) => item.id).join("")
const add = (ids) => ({ type: "add", videos: videos(ids) })
const remove = (ids) => ({ type: "remove", ids: [...ids] })
const order = (ids) => ({ type: "order", ids: [...ids] })

/** A server holding one playlist, whose next requests can be made to fail. */
function setup(ids) {
  const server = { name: "List", ids, failSaves: 0, calls: [] }
  const statuses = []
  let saved
  const writer = createPlaylistWriter({
    delay: 0,
    load: async () => {
      server.calls.push("load")
      return { name: server.name, videos: videos(server.ids) }
    },
    save: async (_, content) => {
      server.calls.push("save")
      if (server.failSaves > 0) {
        server.failSaves--
        // The old rows are gone before the new ones are stored.
        server.ids = ""
        throw new Error("offline")
      }
      server.name = content.name
      server.ids = idsOf(content)
    },
    append: async (_, id) => {
      server.calls.push("append")
      if (server.ids.includes(id)) throw new Error("duplicate")
      server.ids += id
    },
    onStatus: (_, status) => {
      statuses.push(status)
      if (status !== "saving") saved?.()
    },
    onSaved: () => {},
  })
  const settled = () => new Promise((resolve) => (saved = resolve))
  return { server, writer, statuses, settled }
}

test("adding keeps the details already known about a video", () => {
  const known = { name: "", videos: [video("a", { duration: 60 })] }
  const next = applyEdit(known, add("ab"))
  assert.equal(idsOf(next), "ab")
  assert.equal(next.videos[0].duration, 60)
})

test("an order leaves videos it does not know about at the end", () => {
  const next = applyEdit({ name: "", videos: videos("axbyc") }, order("cba"))
  assert.equal(idsOf(next), "cbaxy")
})

test("sorting puts videos without a date or length last either way", () => {
  const list = [
    video("a"),
    video("b", { duration: 10, available_at: "2026-01-02" }),
    video("c", { duration: 20, available_at: "2026-01-01" }),
  ]
  const sorted = (sort) => idsOf({ videos: sortVideos(list, sort) })
  assert.equal(sorted("longest"), "cba")
  assert.equal(sorted("shortest"), "bca")
  assert.equal(sorted("newest"), "bca")
  assert.equal(sorted("oldest"), "cba")
})

test("edits land on what the server has now, in one save", async () => {
  const { server, writer } = setup("abcd")
  const edits = [
    writer.edit(1, remove("a")),
    writer.edit(1, order("dcb")),
    writer.edit(1, add("bef")),
  ]
  // Another device got there first.
  server.ids = "abcdz"
  assert.deepEqual(await Promise.all(edits), [["a"], [], ["e", "f"]])
  assert.equal(server.ids, "dcbzef")
  assert.deepEqual(server.calls, ["load", "save"])
})

test("a single video is appended without rewriting the playlist", async () => {
  const { server, writer } = setup("ab")
  assert.deepEqual(await writer.edit(1, add("c")), ["c"])
  assert.deepEqual(server.calls, ["append"])
})

test("adding videos that are already there changes nothing", async () => {
  const { server, writer } = setup("ab")
  assert.deepEqual(await writer.edit(1, add("a")), [])
  assert.deepEqual(await writer.edit(1, add("ab")), [])
  assert.ok(!server.calls.includes("save"))
})

test("a retry restores the videos a failed save wiped", async () => {
  const { server, writer, statuses, settled } = setup("abc")
  server.failSaves = 1
  const edit = writer.edit(1, remove("b"))
  await settled()
  assert.equal(statuses.at(-1), "failed")
  assert.equal(server.ids, "")
  assert.deepEqual(writer.pending(1), [remove("b")])
  writer.retry(1)
  assert.deepEqual(await edit, ["b"])
  assert.equal(server.ids, "ac")
  assert.deepEqual(writer.pending(1), [])
})

test("editing after a failure retries both edits", async () => {
  const { server, writer, settled } = setup("abc")
  server.failSaves = 1
  const first = writer.edit(1, order("cba"))
  await settled()
  assert.deepEqual(await writer.edit(1, add("d")), ["d"])
  await first
  assert.equal(server.ids, "cbad")
})

test("discarding settles the edit without saving it", async () => {
  const { server, writer, statuses } = setup("abc")
  const edit = writer.edit(1, remove("abc"))
  writer.discard(1)
  assert.equal(await edit, null)
  assert.equal(statuses.at(-1), undefined)
  assert.equal(server.ids, "abc")
})

test("CSV escapes text and never lets a title run as a formula", () => {
  const csv = playlistCsv(
    [
      video("abcdefghijk", {
        title: '=HYPERLINK("x"), "hi"',
        duration: 245,
        available_at: "2026-12-24T09:30:00.000Z",
        topic_id: "Original_Song",
      }),
      video("tw:someone:1", { title: "-歌枠-" }),
    ],
    { origin: "https://holodex.net" }
  )
  const [header, first, second] = csv.split("\r\n")
  assert.ok(header.startsWith("\uFEFF#,Title,"))
  assert.equal(
    first,
    `1,"'=HYPERLINK(""x""), ""hi""",Channel,,stream,Original Song,2026-12-24 09:30:00,0:04:05,,https://holodex.net/watch/abcdefghijk,https://www.youtube.com/watch?v=abcdefghijk`
  )
  assert.ok(second.startsWith("2,'-歌枠-,"))
  assert.ok(second.endsWith("https://www.twitch.tv/someone"))
})

test("CSV file names survive Windows", () => {
  const date = new Date("2026-12-24T12:00:00Z")
  assert.equal(csvFileName('A/B: "C"?', date), "A B   C 2026-12-24.csv")
  assert.equal(csvFileName("???", date), "playlist 2026-12-24.csv")
})
