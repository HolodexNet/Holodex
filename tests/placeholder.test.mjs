import assert from "node:assert/strict"
import test from "node:test"
import {
  buildPlaceholder,
  draftFromVideo,
  draftIssues,
  draftStart,
  draftVideo,
  findClash,
  monthDays,
  parseClock,
  readInvite,
  readSaveResponse,
  zonedTime,
} from "../src/lib/placeholder.ts"

const channel = { id: "UC_test", name: "Test", type: "vtuber" }
const draft = (changes = {}) => ({
  channel,
  type: "external-stream",
  title: "Watchalong",
  jpTitle: "",
  link: "twitch.tv/test",
  thumbnail: "",
  certainty: "certain",
  day: "2027-01-05",
  clock: "21:00",
  timeZone: "Asia/Tokyo",
  minutes: "90",
  ...changes,
})
const iso = (at) => new Date(at).toISOString()

test("times are read however a schedule writes them", () => {
  for (const [text, minutes] of [
    ["21:00", 1260],
    ["２１：００", 1260],
    ["2130", 1290],
    ["930", 570],
    ["9", 540],
    ["21時", 1260],
    ["21時30分", 1290],
    ["21時半", 1290],
    ["9:30 PM", 1290],
    ["12am", 0],
    ["12pm", 720],
    ["25:30", 1530],
  ])
    assert.equal(parseClock(text), minutes, text)
  for (const text of ["", "30:00", "21:60", "21:5", "13pm", "0am", "soon"])
    assert.equal(parseClock(text), null, text)
})

test("a start past 24:00 lands on the next day", () => {
  assert.equal(
    iso(draftStart(draft({ clock: "25:30" }))),
    "2027-01-05T16:30:00.000Z"
  )
})

test("times follow daylight saving on both sides of a change", () => {
  const la = (day, minutes) =>
    iso(zonedTime(day, minutes, "America/Los_Angeles"))
  assert.equal(la("2027-03-14", 60), "2027-03-14T09:00:00.000Z")
  assert.equal(la("2027-03-14", 180), "2027-03-14T10:00:00.000Z")
  assert.equal(la("2027-11-07", 30), "2027-11-07T07:30:00.000Z")
  assert.equal(la("2027-11-07", 180), "2027-11-07T11:00:00.000Z")
})

test("a month is whole weeks from the locale's first weekday", () => {
  // 1 January 2027 is a Friday.
  assert.equal(monthDays("2027-01", 0)[0], "2026-12-27")
  assert.equal(monthDays("2027-01", 1)[0], "2026-12-28")
  assert.equal(monthDays("2027-02", 1)[0], "2027-02-01")
})

test("only a new placeholder has to be recent", () => {
  const now = Date.parse("2027-01-07T00:00:00Z")
  assert.deepEqual(draftIssues(draft(), now), { time: "timePast" })
  assert.deepEqual(draftIssues(draft(), now, true), {})
})

test("empty optional fields are left out, and cleared on an update", () => {
  const sent = (id) =>
    JSON.parse(JSON.stringify(buildPlaceholder(draft(), {}, id)))
  const created = sent()
  assert.equal("id" in created, false)
  assert.equal("jp_name" in created.title, false)
  assert.equal("thumbnail" in created.title, false)
  assert.equal(created.title.link, "https://twitch.tv/test")
  assert.equal(created.duration, 5400)
  const updated = sent("abc")
  assert.equal(updated.id, "abc")
  assert.equal(updated.title.jp_name, null)
  assert.equal(updated.title.thumbnail, null)
})

test("editing starts from what was saved", () => {
  const original = draft({
    jpTitle: "同時視聴",
    link: "https://twitch.tv/test",
  })
  const { channel: _, ...rest } = original
  const { channel: __, ...restored } = draftFromVideo(
    draftVideo(original, channel, "abc"),
    "Asia/Tokyo"
  )
  assert.deepEqual(restored, rest)
})

test("clashes follow the server: any entry for YouTube, else the same kind", () => {
  const start = Date.parse("2027-01-05T12:00:00Z")
  const at = (minutes, placeholderType) => ({
    id: `${minutes}`,
    available_at: iso(start + minutes * 60_000),
    placeholderType,
  })
  const stream = at(10)
  assert.equal(findClash([stream], "scheduled-yt-stream", start), stream)
  assert.equal(findClash([stream], "event", start), null)
  const event = at(-15, "event")
  assert.equal(findClash([event], "event", start), event)
  assert.equal(findClash([at(16, "event")], "event", start), null)
})

test("a refusal with status 200 is not taken for success", () => {
  assert.deepEqual(readSaveResponse([{ id: "abc" }]), {
    kind: "saved",
    id: "abc",
  })
  const placeholder = { id: "other" }
  assert.deepEqual(
    readSaveResponse({ error: "Failed - Another", placeholder }),
    { kind: "clash", video: placeholder }
  )
  assert.deepEqual(
    readSaveResponse(":x: Are you sure you typed in the **link** correctly?"),
    {
      kind: "refused",
      message: "Are you sure you typed in the link correctly?",
    }
  )
  for (const junk of ["<!doctype html>", [], null, {}])
    assert.deepEqual(readSaveResponse(junk), { kind: "refused", message: "" })
})

test("a bot link's token is read as UTF-8, and nonsense is ignored", () => {
  const payload = Buffer.from(
    JSON.stringify({
      user: "すい",
      name: "123",
      link: "inv",
      exp: 1_800_000_000,
    })
  ).toString("base64url")
  assert.deepEqual(readInvite(`h.${payload}.s`), {
    token: `h.${payload}.s`,
    user: "すい",
    server: "123",
    link: "inv",
    expires: 1_800_000_000_000,
  })
  for (const token of [null, "", "x", "a.b.c"])
    assert.equal(readInvite(token), null)
})
