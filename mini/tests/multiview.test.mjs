import assert from "node:assert/strict"
import test from "node:test"
import { chatCells, streamCells, streamId } from "../src/lib/multiview/cells.ts"
import { resolveChats } from "../src/lib/multiview/chat.ts"
import {
  decodeLayout,
  decodeToCells,
  encodeLayout,
} from "../src/lib/multiview/codec.ts"
import { isRectFree } from "../src/lib/multiview/grid.ts"
import {
  addStream,
  applyLayout,
  clearCell,
  emptyLayout,
  setContent,
  swapRects,
} from "../src/lib/multiview/layout.ts"
import { PRESETS, pickAutoPreset } from "../src/lib/multiview/presets.ts"
import { parseSource } from "../src/lib/multiview/source.ts"

const A = "dQw4w9WgXcQ"
const B = "aaaaaaaaaaa"
const C = "bbbbbbbbbbb"
const D = "ccccccccccc"
const E = "ddddddddddd"
const video = (videoId) => ({ type: "video", videoId })

const ids = (cells) => new Set(cells.map((cell) => cell.id))

test("decode reads videos, chats, twitch and drops controls", () => {
  const cells = decodeToCells(
    `AAUY${A},UAEYchat,AAAAcontrol,AMEEtwitchHololive`
  )
  assert.equal(cells.length, 3)
  const byContent = (type) => cells.find((c) => c.content?.type === type)
  assert.equal(byContent("video").content.videoId, A)
  assert.equal(byContent("twitch").content.login, "hololive")
  assert.equal(byContent("chat").content.target.kind, "auto")
})

test("decode ignores labels, twitch VODs and unknown content", () => {
  const cells = decodeToCells(`AAUY${A}Fubuki,KAEMtwitch:v123,UAEYsomething`)
  assert.equal(cells.find((c) => c.rect.x === 0).content.videoId, A)
  assert.equal(cells.find((c) => c.rect.x === 10).content, null)
  assert.equal(cells.find((c) => c.rect.x === 20).content, null)
})

test("decode rejects garbage", () => {
  for (const input of ["", ",", "xyz", "AA", "!!!!", "AAU", "../../etc"]) {
    assert.equal(decodeLayout(input), null, JSON.stringify(input))
  }
  assert.equal(decodeLayout("AAAAcontrol"), null)
})

test("decode clamps rects onto the grid and caps the cell count", () => {
  const [cell] = decodeToCells("ZZZZ")
  assert.deepEqual(cell.rect, { x: 0, y: 0, w: 24, h: 24 })
  const many = Array.from({ length: 100 }, (_, i) => `A${"ABCDEFGH"[i % 8]}BB`)
  assert.equal(decodeLayout(many.join(",")).slots.length, 64)
})

test("v4 example layouts round-trip", () => {
  for (const encoded of [
    `AAUY${A},UAEYchat`,
    "AAKM,KAKM,UAEMchat0,AMKM,KMKM,UMEMchat0",
    `AAMY${A},MAMY${B},SAGYchat-${C}`,
    `AAMY${A},MAMYtwitchhololive,SAGYchat1`,
  ]) {
    // Decoding sorts, and encoding writes the sorted order back.
    const sorted = encoded.split(",").sort().join(",")
    assert.equal(encodeLayout(decodeToCells(encoded)), sorted)
  }
})

test("encode sorts by rect and numbers chats by sorted video order", () => {
  const cells = decodeToCells(`MAMY${B},AAMY${A},UAEYchat`)
  const chat = chatCells(cells)[0]
  // Point the chat at the video that sorts second.
  const second = streamCells(cells)[1]
  chat.content = {
    type: "chat",
    target: { kind: "stream", id: streamId(second.content) },
  }
  assert.equal(encodeLayout(cells), `AAMY${A},MAMY${B},UAEYchat1`)
})

test("encoding without videos keeps only the shape", () => {
  const cells = decodeToCells(`AAUY${A},UAEYchat-${B}`)
  assert.equal(encodeLayout(cells, { includeVideo: false }), "AAUY,UAEYchat")
})

test("chats count videos in decoded order and avoid duplicates", () => {
  const cells = decodeToCells(`AAMY${A},MAMY${B},SAEYchat1,UAEYchat`)
  const resolved = resolveChats(cells)
  const [first, second] = chatCells(cells)
  const sources = streamCells(cells)
  assert.equal(resolved.get(first.id).sourceCellId, sources[1].id)
  // The second chat prefers nothing, so it takes the video left unserved.
  assert.equal(resolved.get(second.id).sourceCellId, sources[0].id)
})

test("a fixed chat for a stream off the grid still resolves", () => {
  const cells = decodeToCells(`AAUY${A},UAEYchat-${B}`)
  const resolved = resolveChats(cells).get(chatCells(cells)[0].id)
  assert.equal(resolved.sourceCellId, null)
  assert.deepEqual(resolved.stream, video(B))
})

test("every preset decodes and has non-overlapping cells", () => {
  for (const preset of PRESETS) {
    const cells = decodeToCells(preset.id)
    for (const cell of cells) {
      assert.ok(isRectFree(cells, cell.rect, cell.id), preset.name)
    }
  }
})

test("auto-layout picks the default that keeps chats", () => {
  assert.equal(pickAutoPreset(2, 0).name, "2 videos")
  // No 3-video default has chats, so a roomier non-default is chosen.
  assert.equal(pickAutoPreset(3, 1).chatCount, 2)
  assert.equal(pickAutoPreset(5, 2).name, "5 videos + 2 chats")
  assert.equal(pickAutoPreset(5, 0).name, "5 videos")
  // 15 has no default, so the next size up is used.
  assert.equal(pickAutoPreset(15, 0).videoCount, 16)
  assert.equal(pickAutoPreset(17, 0), null)
})

test("adding videos reuses cell ids so players never reload", () => {
  let cells = addStream(emptyLayout(), video(A)).cells
  assert.equal(
    cells.find((c) => c.content?.type === "video").content.muted,
    false
  )
  const first = streamCells(cells)[0].id
  const chat = chatCells(cells)[0].id
  const seen = [ids(cells)]
  for (const id of [B, C, D, E]) {
    const added = addStream(cells, video(id))
    assert.ok(added.placed)
    cells = added.cells
    seen.push(ids(cells))
  }
  assert.equal(streamCells(cells).length, 5)
  // Everything that was there before is still there, under the same id.
  for (let i = 1; i < seen.length; i++) {
    for (const id of seen[i - 1]) {
      if (id === chat && i > 0) continue
      assert.ok(seen[i].has(id), `step ${i} lost ${id}`)
    }
  }
  assert.ok(ids(cells).has(first))
  assert.ok(ids(cells).has(chat))
  // Later additions start muted.
  const muted = streamCells(cells).filter((c) => c.content.muted)
  assert.equal(muted.length, 4)
  assert.equal(
    cells.find((c) => c.id === first).content.videoId,
    A,
    "the first video keeps its content"
  )
})

test("auto-layout keeps the number of chats where it can", () => {
  let cells = addStream(emptyLayout(), video(A)).cells
  cells = addStream(cells, video(B)).cells
  // 1 chat, 2 videos: "Side Chat 2".
  assert.equal(chatCells(cells).length, 1)
  // No 3-video layout has exactly one chat; the roomier one beats dropping it.
  cells = addStream(cells, video(C)).cells
  assert.equal(chatCells(cells).length, 2)
  assert.equal(streamCells(cells).length, 3)
})

test("applying a smaller layout drops the extras and releases their chats", () => {
  const cells = decodeToCells(`AAMM${A},AMMM${B},MAMM${C},MMGMchat-${C}`)
  const { cells: next, dropped } = applyLayout(
    cells,
    decodeLayout("AAMY,MAMYchat")
  )
  assert.equal(dropped, 2)
  assert.equal(streamCells(next).length, 1)
  const chat = chatCells(next)[0]
  assert.equal(chat.content.target.kind, "auto")
})

test("applying a preset keeps videos and chats in on-screen order", () => {
  const cells = decodeToCells(`AAMY${A},MAMY${B},SAEYchat1`)
  const before = streamCells(cells).map((c) => c.id)
  const { cells: next } = applyLayout(
    cells,
    decodeLayout("AAMM,AMMM,MAMM,MMGMchat,SMGMchat")
  )
  const after = streamCells(next)
  assert.deepEqual(
    after.slice(0, 2).map((c) => c.id),
    before
  )
  assert.deepEqual(
    after.slice(0, 2).map((c) => c.content.videoId),
    [A, B]
  )
  // The chat still serves the second video after the move.
  const chat = chatCells(next).find((c) => c.id === chatCells(cells)[0].id)
  assert.equal(resolveChats(next).get(chat.id).sourceCellId, before[1])
})

test("swapping keeps chats paired with their videos", () => {
  const cells = decodeToCells(`AAMY${A},MAMY${B},SAEYchat1`)
  const [a, b] = streamCells(cells)
  const chat = chatCells(cells)[0]
  const swapped = swapRects(cells, a.id, b.id)
  assert.equal(resolveChats(swapped).get(chat.id).sourceCellId, b.id)
})

test("replacing a video moves its fixed chats along, clearing releases them", () => {
  const cells = decodeToCells(`AAMY${A},MAMY${B},SAEYchat1`)
  const [a, b] = streamCells(cells)
  const chatId = chatCells(cells)[0].id
  const pinned = applyLayout(cells, decodeLayout("AAMY,MAMY,SAEYchat")).cells
  const target = (list) => list.find((c) => c.id === chatId).content.target
  assert.deepEqual(target(pinned), { kind: "stream", id: B })
  const replaced = setContent(pinned, b.id, video(C))
  assert.deepEqual(target(replaced), { kind: "stream", id: C })
  assert.equal(target(clearCell(pinned, b.id)).kind, "auto")
  assert.ok(a)
})

test("source parsing understands the usual links", () => {
  const cases = {
    [A]: video(A),
    [`https://www.youtube.com/watch?v=${A}&t=3`]: video(A),
    [`youtu.be/${A}?si=x`]: video(A),
    [`https://www.youtube.com/live/${A}`]: video(A),
    [`https://youtube.com/shorts/${A}`]: video(A),
    [`https://www.youtube.com/embed/${A}`]: video(A),
    [`https://m.youtube.com/watch?v=${A}`]: video(A),
    [`https://holodex.net/watch/${A}`]: video(A),
    "https://www.twitch.tv/Hololive": { type: "twitch", login: "hololive" },
    "https://www.twitch.tv/videos/123": null,
    "https://example.com/watch?v=dQw4w9WgXcQ": null,
    "not a link": null,
    "": null,
  }
  for (const [input, expected] of Object.entries(cases)) {
    assert.deepEqual(parseSource(input), expected, input)
  }
})
