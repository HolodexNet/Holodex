import assert from "node:assert/strict"
import test from "node:test"
import {
  emptyMusicSearch,
  MUSIC_TOKENS,
  musicTokensOf,
  parseMusicSearch,
  toMusicSearchParams,
  withMusicTokens,
} from "../src/lib/musicdex/search-query.ts"
import { suggestDates } from "../src/lib/search-dates.ts"
import { matchCategories, readInput } from "../src/lib/search-input.ts"
import {
  emptySearch,
  parseSearchParams,
  toSearchParams,
} from "../src/lib/search-query.ts"
import { tokensOf, VIDEO_TOKENS, withTokens } from "../src/lib/search-tokens.ts"

const { add: addToken, remove: removeToken } = VIDEO_TOKENS

const names = {
  search: "検索",
  channel: "チャンネル",
  org: "所属",
  topic: "配信内容",
  type: "動画のタイプ",
  from: "開始日",
  to: "終了日",
  song: "歌",
  lang: "言語",
  comments: "コメント",
}

const token = (category, value) => ({ category, value })
const build = (...tokens) => tokens.reduce(addToken, [])
const parse = (query) => parseSearchParams(new URLSearchParams(query))

test("a prefix is read in the UI language, in English, and with either colon", () => {
  for (const text of ["所属: holo", "所属：holo", "org:holo", " ORG : holo "])
    assert.deepEqual(readInput(text, VIDEO_TOKENS, names), {
      category: "org",
      value: "holo",
    })
  assert.deepEqual(readInput("vtuber:", VIDEO_TOKENS, names), {
    category: "channel",
    value: "",
  })
})

test("a colon in ordinary text or a link is not a prefix", () => {
  for (const text of [
    "Re:Zero",
    "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
    "constructor: x",
  ])
    assert.deepEqual(readInput(text, VIDEO_TOKENS, names), {
      category: null,
      value: text,
    })
})

test("typing the start of a filter's name offers it once", () => {
  assert.deepEqual(matchCategories("to", VIDEO_TOKENS, names), ["topic", "to"])
  assert.deepEqual(matchCategories("コメ", VIDEO_TOKENS, names), ["comments"])
})

test("single filters are replaced while channels, orgs and topics add up", () => {
  assert.deepEqual(
    build(
      token("search", "karaoke"),
      token("org", "Hololive"),
      token("org", "Nijisanji"),
      token("org", "Hololive"),
      token("search", "singing")
    ),
    [
      token("org", "Nijisanji"),
      token("org", "Hololive"),
      token("search", "singing"),
    ]
  )
})

test("comment search never sits next to filters it can't apply", () => {
  const comments = build(
    token("channel", "UC1"),
    token("search", "karaoke"),
    token("from", "2024-01-01"),
    token("comments", "encore")
  )
  assert.deepEqual(comments, [
    token("channel", "UC1"),
    token("comments", "encore"),
  ])
  // Going back to a video filter keeps the words.
  assert.deepEqual(addToken(comments, token("song", "many")), [
    token("channel", "UC1"),
    token("search", "encore"),
    token("song", "many"),
  ])
})

test("a date range that would be empty drops the older end", () => {
  assert.deepEqual(
    build(token("to", "2023-12-31"), token("from", "2024-06-01")),
    [token("from", "2024-06-01")]
  )
  assert.equal(
    build(token("from", "2024-06-01"), token("to", "2024-06-01")).length,
    2
  )
})

test("a clip language brings the clip type along, and leaves with it", () => {
  const clips = build(token("type", "stream"), token("lang", "en"))
  assert.deepEqual(clips, [token("type", "clip"), token("lang", "en")])
  assert.deepEqual(removeToken(clips, clips[0]), [])
  assert.deepEqual(addToken(clips, token("type", "stream")), [
    token("type", "stream"),
  ])
})

test("filters survive the trip through chips and the URL", () => {
  for (const query of [
    "q=karaoke&ch=UC1&ch=UC2&topic=singing&org=Hololive&type=clip&lang=en&lang=ja&from=2024-01-01&to=2024-12-31&song=many&sort=views",
    "q=encore&in=comments&ch=UC1&type=stream&sort=oldest",
    "type=clip&lang=",
  ]) {
    const state = parse(query)
    const next = withTokens(state, tokensOf(state))
    assert.deepEqual(next, state)
    assert.deepEqual(parseSearchParams(toSearchParams(next)), state)
  }
})

test("a comment search link loses what comment search can't do", () => {
  const state = parse(
    "q=encore&in=comments&from=2024-01-01&song=one&type=placeholder&sort=views"
  )
  assert.deepEqual(state, {
    ...emptySearch(),
    text: "encore",
    mode: "comments",
  })
})

test("a year or month covers the whole period", () => {
  const read = (text, edge) => suggestDates(text, edge, "en").map((x) => x.date)
  assert.deepEqual(read("2024", "from"), ["2024-01-01"])
  assert.deepEqual(read("2024", "to"), ["2024-12-31"])
  assert.deepEqual(read("2024-02", "to"), ["2024-02-29"])
  assert.deepEqual(read("2024/5/1", "to"), ["2024-05-01"])
  assert.deepEqual(read("2024年5月", "from"), ["2024-05-01"])
  assert.deepEqual(read("2023-02-29", "from"), [])
})

test("dates can be written out in the UI language or in English", () => {
  const today = new Date(2026, 4, 31)
  const read = (text, locale) =>
    suggestDates(text, "from", locale, today).map((x) => x.date)
  assert.deepEqual(read("3 weeks ago", "en"), ["2026-05-10"])
  assert.deepEqual(read("先月", "ja"), ["2026-04-30"])
  assert.deepEqual(read("３日前", "ja"), ["2026-05-28"])
  assert.deepEqual(read("last month", "ja"), ["2026-04-30"])
  assert.deepEqual(read("vor 1 jahr", "de"), ["2025-05-31"])
  assert.deepEqual(read("nonsense", "en"), [])
  assert.deepEqual(read("0", "en"), ["2026-05-31"])
  // Typing "2024" passes through "202", which is not 202 years ago.
  assert.ok(read("202", "en").every((date) => date >= "2000"))
})

const music = (query) => parseMusicSearch(new URLSearchParams(query))
const buildMusic = (...tokens) => tokens.reduce(MUSIC_TOKENS.add, [])

test("music takes one organization, and its sub-organizations go with it", () => {
  const tokens = buildMusic(
    token("org", "Hololive"),
    token("suborg", "Gen 1"),
    token("suborg", "Gen 2")
  )
  assert.equal(tokens.length, 3)
  assert.deepEqual(MUSIC_TOKENS.add(tokens, token("org", "Nijisanji")), [
    token("org", "Nijisanji"),
  ])
  assert.deepEqual(MUSIC_TOKENS.remove(tokens, tokens[0]), [])
})

test("a music channel and an organization replace each other", () => {
  const org = buildMusic(
    token("song", "Vampire"),
    token("org", "Hololive"),
    token("suborg", "Gen 1")
  )
  const channels = buildMusic(...org, token("channel", "UC1"))
  assert.deepEqual(channels, [
    token("song", "Vampire"),
    token("channel", "UC1"),
  ])
  assert.deepEqual(MUSIC_TOKENS.add(channels, token("org", "Hololive")), [
    token("song", "Vampire"),
    token("org", "Hololive"),
  ])
})

test("music filters survive the trip through chips and the URL", () => {
  for (const query of [
    "q=king&song=Vampire&artist=DECO*27&channelId=UC1%0AUC2&type=mv&sort=oldest&from=2024-01-01&to=2024-12-31",
    "org=Hololive&suborg=Gen+1%0AGen+2&type=stream",
  ]) {
    const state = music(query)
    assert.equal(
      toMusicSearchParams(state).size,
      [...new URLSearchParams(query)].length
    )
    const next = withMusicTokens(state, musicTokensOf(state))
    assert.deepEqual(next, state)
    assert.deepEqual(parseMusicSearch(toMusicSearchParams(next)), state)
  }
})

test("a music link drops values that make no sense", () => {
  assert.deepEqual(
    music("type=karaoke&sort=random&from=yesterday&suborg=Gen+1&page=3"),
    emptyMusicSearch()
  )
})
