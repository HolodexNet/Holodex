import assert from "node:assert/strict"
import test from "node:test"

import {
  rememberVideoEdit,
  withMentionAdditions,
} from "../src/lib/mention-cache.ts"
import { canQuickLabelSong } from "../src/lib/video-edit/routes.ts"
import { quickSongName } from "../src/lib/video-edit/songs.ts"

const video = {
  id: "abcdefghijk",
  channel: { id: "singer" },
  type: "stream",
  status: "past",
  duration: 599,
  topic_id: "Music_Cover",
  title: "【Cover】Song / Singer",
}

test("quick song labeling uses exact music topics and a finished, editable video under ten minutes", () => {
  for (const topic_id of ["Music_Cover", "Original_Song", "singing"])
    assert.ok(canQuickLabelSong({ ...video, topic_id }))
  for (const change of [
    { duration: 600 },
    { duration: null },
    { duration: 12 },
    { status: "live" },
    { type: "clip" },
    { id: "tw:singer:123" },
    { topic_id: null },
    { topic_id: "Music" },
    { topic_id: "singing_game" },
  ])
    assert.equal(
      canQuickLabelSong({ ...video, ...change }),
      false,
      JSON.stringify(change)
    )
})

test("title suggestions remove cover credits and keep punctuation inside a quoted song name", () => {
  assert.equal(quickSongName(video.title), "Song")
  assert.equal(
    quickSongName("星街すいせい『夜 / 星』【オリジナル】"),
    "夜 / 星"
  )
  assert.equal(quickSongName("[MV] Midnight (Cover by A)"), "Midnight")
  assert.equal(quickSongName("夜明け／歌ってみた"), "夜明け")
  assert.equal(quickSongName("Re:Start (Acoustic)"), "Re:Start (Acoustic)")
})

test("the watch timeline and count retain the confirmed setlist across other edits and stale reads", () => {
  const songs = [{ id: "song", name: "Song", start: 4, end: 200 }]
  rememberVideoEdit(video.id, { songs })
  rememberVideoEdit(video.id, { topicId: "Original_Song" })
  const updated = withMentionAdditions({ ...video, songcount: 0, songs: [] })
  assert.deepEqual(updated.songs, songs)
  assert.equal(updated.songcount, 1)
  assert.equal(updated.topic_id, "Original_Song")
  rememberVideoEdit(video.id, { songs: [] })
  const cleared = withMentionAdditions(updated)
  assert.deepEqual(cleared.songs, [])
  assert.equal(cleared.songcount, 0)
})
