import assert from "node:assert/strict"
import test from "node:test"

import { editDraft, patchOf } from "../src/lib/editor/channel-draft.ts"
import { segmentTitle } from "../src/lib/editor/highlight.ts"
import {
  parseChannelLines,
  parseVideoLines,
} from "../src/lib/editor/ops-parse.ts"

test("highlights count code points, so emoji do not shift them", () => {
  assert.deepEqual(segmentTitle("🎤🔥【メン限】歌", [{ start: 3, end: 6 }]), [
    { text: "🎤🔥【", match: false },
    { text: "メン限", match: true },
    { text: "】歌", match: false },
  ])
})

test("highlights merge overlaps and ignore spans outside the title", () => {
  const spans = [
    { start: 2, end: 4 },
    { start: 0, end: 3 },
    { start: 9, end: 12 },
  ]
  assert.deepEqual(segmentTitle("abcde", spans), [
    { text: "abcd", match: true },
    { text: "e", match: false },
  ])
})

test("video lines accept every link shape and drop repeats", () => {
  const id = "dQw4w9WgXcQ"
  const parsed = parseVideoLines(
    [
      id,
      `https://www.youtube.com/watch?t=5&v=${id}`,
      `youtu.be/${id}?si=x`,
      "https://youtube.com/shorts/aaaaaaaaaaa",
      `https://holodex.net/watch/${id}`,
      "",
      "https://example.com/watch?v=bbbbbbbbbbb",
      "https://youtube.com/@someone",
    ].join("\n")
  )
  assert.deepEqual(parsed.ids, [id, "aaaaaaaaaaa"])
  assert.equal(parsed.duplicates, 3)
  assert.deepEqual(
    parsed.invalid.map((line) => line.line),
    [7, 8]
  )
})

test("channel lines normalise handles and reject videos", () => {
  const id = `UC${"a".repeat(22)}`
  const parsed = parseChannelLines(
    [
      id,
      `https://www.youtube.com/channel/${id}/videos`,
      "@SomeOne",
      "https://youtube.com/@someone",
      "https://youtu.be/dQw4w9WgXcQ",
      "just a name",
    ].join("\n")
  )
  assert.deepEqual(parsed.ids, [id, "@someone"])
  assert.equal(parsed.duplicates, 2)
  assert.equal(parsed.invalid.length, 2)
})

const channel = {
  english_name: "Gawr Gura",
  org: "Hololive",
  suborg: "03English",
  lang: "en",
  twitter: null,
  twitch: "",
  inactive: false,
}

test("leaving an org drops its group, and returning restores it", () => {
  const moved = editDraft(channel, {}, { org: "Nijisanji" })
  assert.deepEqual(moved, { org: "Nijisanji", suborg: null })
  assert.deepEqual(editDraft(channel, moved, { org: "Hololive" }), {})
})

test("a channel patch holds only real changes, with the stored values", () => {
  let draft = editDraft(channel, {}, { english_name: "Gawr Gura " })
  // Kept while typing, so the next word can follow the space.
  assert.equal(draft.english_name, "Gawr Gura ")
  draft = editDraft(channel, draft, { twitch: null, inactive: true })
  assert.deepEqual(patchOf(channel, draft), {
    changes: { inactive: true },
    expected: { inactive: false },
  })
})
