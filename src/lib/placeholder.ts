/**
 * Placeholders: schedule entries for streams and events that have no video yet.
 * Free of React and the DOM. Contract: dev-docs-handoff/placeholders.md.
 */
import type {
  ChannelSummary,
  PlaceholderCertainty,
  PlaceholderCredits,
  PlaceholderType,
  Video,
} from "./types.ts"

const MINUTE = 60_000
const DAY = 24 * 60 * MINUTE

export const PLACEHOLDER_TYPES: readonly PlaceholderType[] = [
  "scheduled-yt-stream",
  "external-stream",
  "event",
]

export const TITLE_MIN = 3
export const TITLE_MAX = 100

/** How far ahead the live feeds look, and so when a placeholder shows up. */
export const FEED_HORIZON_MS = 2 * DAY

const CLASH_MS = 15 * MINUTE

export interface PlaceholderDraft {
  channel: ChannelSummary | null
  type: PlaceholderType
  title: string
  jpTitle: string
  link: string
  thumbnail: string
  certainty: PlaceholderCertainty
  /** `YYYY-MM-DD` in the draft's time zone. */
  day: string
  /** The start time as typed; see `parseClock`. */
  clock: string
  timeZone: string
  /** Expected length, as typed. */
  minutes: string
}

/** The page's address, for a new placeholder or an existing one. */
export function placeholderPath(
  params: { id?: string; channel?: string; token?: string } = {}
): string {
  const query = new URLSearchParams(
    Object.entries(params).filter((entry): entry is [string, string] =>
      Boolean(entry[1])
    )
  ).toString()
  return query ? `/add_placeholder?${query}` : "/add_placeholder"
}

/** Whether the video is an entry this form can change, wherever it streams. */
export function isPlaceholderEntry(video: Pick<Video, "id" | "type">): boolean {
  return (
    (video.type === "placeholder" || video.type === "legacy-placeholder") &&
    !video.id.includes(":")
  )
}

// -- Dates and times ---------------------------------------------------------

/**
 * Minutes after midnight from a time as people write it: `21:00`, `2130`, `9pm`
 * or `21時半`. Goes past 24:00 as Japanese schedules do for late nights, where
 * `25:30` is half past one the next morning.
 */
export function parseClock(input: string): number | null {
  const text = input.normalize("NFKC").replace(/\s+/g, "").toLowerCase()
  const match =
    /^(\d{1,2})(?:[:.時h](?:(\d{2})分?|(半))?|(\d{2}))?(am|pm)?$/.exec(text)
  if (!match) return null
  const [, hour, after, half, joined, meridiem] = match
  const minutes = half ? 30 : Number(after ?? joined ?? 0)
  let hours = Number(hour)
  if (meridiem) {
    if (hours < 1 || hours > 12) return null
    hours = (hours % 12) + (meridiem === "pm" ? 12 : 0)
  }
  return hours > 29 || minutes > 59 ? null : hours * 60 + minutes
}

export function clockText(minutes: number): string {
  const pad = (n: number) => String(n).padStart(2, "0")
  return `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`
}

const zoneFormats = new Map<string, Intl.DateTimeFormat>()

/** What a clock in the zone reads at that moment, written as if it were UTC. */
function wallTime(at: number, timeZone: string): number {
  let format = zoneFormats.get(timeZone)
  if (!format) {
    format = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
    })
    zoneFormats.set(timeZone, format)
  }
  const part = Object.fromEntries(
    format.formatToParts(at).map(({ type, value }) => [type, Number(value)])
  )
  return Date.UTC(part.year, part.month - 1, part.day, part.hour, part.minute)
}

/** Epoch milliseconds of a time on a day in a zone. */
export function zonedTime(
  day: string,
  minutes: number,
  timeZone: string
): number {
  const [year, month, date] = day.split("-").map(Number)
  const wall = Date.UTC(year, month - 1, date, 0, minutes)
  const offset = (at: number) => wallTime(at, timeZone) - at
  // The first guess can land on the other side of a daylight saving change.
  return wall - offset(wall - offset(wall))
}

export function zonedDay(at: number, timeZone: string): string {
  return new Date(wallTime(at, timeZone)).toISOString().slice(0, 10)
}

export function addDays(day: string, count: number): string {
  return new Date(Date.parse(`${day}T00:00Z`) + count * DAY)
    .toISOString()
    .slice(0, 10)
}

export function shiftMonth(month: string, count: number): string {
  const [year, index] = month.split("-").map(Number)
  return new Date(Date.UTC(year, index - 1 + count)).toISOString().slice(0, 7)
}

/** Six whole weeks around a `YYYY-MM` month; `firstWeekday` 0 is Sunday. */
export function monthDays(month: string, firstWeekday: number): string[] {
  const first = `${month}-01`
  const weekday = new Date(`${first}T00:00Z`).getUTCDay()
  const lead = (weekday - firstWeekday + 7) % 7
  return Array.from({ length: 42 }, (_, i) => addDays(first, i - lead))
}

/** When the draft starts, or `null` while its time can't be read. */
export function draftStart(
  draft: Pick<PlaceholderDraft, "day" | "clock" | "timeZone">
): number | null {
  const minutes = parseClock(draft.clock)
  return minutes === null ? null : zonedTime(draft.day, minutes, draft.timeZone)
}

// -- Links -------------------------------------------------------------------

/** A web address, `""` when empty, or `null` when it isn't one. */
export function normalizeLink(input: string): string | null {
  const text = input.trim()
  if (!text) return ""
  if (/\s/.test(text)) return null
  const link = /^https?:\/\//i.test(text) ? text : `https://${text}`
  try {
    return new URL(link).hostname.includes(".") ? link : null
  } catch {
    return null
  }
}

const TYPE_BY_HOST: [RegExp, PlaceholderType][] = [
  [/(^|\.)(youtube\.com|youtu\.be)$/, "scheduled-yt-stream"],
  [
    /(^|\.)(twitch\.tv|twitcasting\.tv|bilibili\.com|nicovideo\.jp|openrec\.tv|kick\.com)$/,
    "external-stream",
  ],
  [/(^|\.)(spwn\.jp|zaiko\.io|eplus\.jp|z-an\.com|l-tike\.com)$/, "event"],
]

/** What a link most likely announces, when its site gives that away. */
export function guessType(input: string): PlaceholderType | null {
  const link = normalizeLink(input)
  if (!link) return null
  const { hostname, pathname } = new URL(link)
  if (
    /(^|\.)(x|twitter)\.com$/.test(hostname) &&
    pathname.startsWith("/i/spaces/")
  )
    return "external-stream"
  return TYPE_BY_HOST.find(([host]) => host.test(hostname))?.[1] ?? null
}

// -- Checking a draft --------------------------------------------------------

export type DraftIssue =
  | "channelMissing"
  | "titleShort"
  | "titleLong"
  | "linkMissing"
  | "linkInvalid"
  | "timeMissing"
  | "timeInvalid"
  | "timePast"
  | "minutesInvalid"

export type DraftField =
  "channel" | "title" | "link" | "thumbnail" | "time" | "minutes"

/** What the server would refuse. It takes any time for an existing entry. */
export function draftIssues(
  draft: PlaceholderDraft,
  now: number,
  editing = false
): Partial<Record<DraftField, DraftIssue>> {
  const issues: Partial<Record<DraftField, DraftIssue>> = {}
  if (!draft.channel) issues.channel = "channelMissing"

  const title = draft.title.trim()
  if (title.length < TITLE_MIN) issues.title = "titleShort"
  else if (title.length > TITLE_MAX) issues.title = "titleLong"

  const link = normalizeLink(draft.link)
  if (!link) issues.link = link === "" ? "linkMissing" : "linkInvalid"
  if (normalizeLink(draft.thumbnail) === null) issues.thumbnail = "linkInvalid"

  const start = draftStart(draft)
  if (start === null)
    issues.time = draft.clock.trim() ? "timeInvalid" : "timeMissing"
  else if (!editing && start < now - DAY) issues.time = "timePast"

  if (!(Number(draft.minutes) > 0)) issues.minutes = "minutesInvalid"
  return issues
}

/** The entry that would make the server turn this one down, if any. */
export function findClash(
  schedule: readonly Video[],
  type: PlaceholderType,
  start: number
): Video | null {
  return (
    schedule.find((video) => {
      const time = new Date(
        video.available_at ?? video.start_scheduled ?? NaN
      ).getTime()
      return (
        Math.abs(time - start) <= CLASH_MS &&
        (type === "scheduled-yt-stream" || video.placeholderType === type)
      )
    }) ?? null
  )
}

// -- Talking to the server ---------------------------------------------------

export interface PlaceholderWrite {
  /** Updates this entry, which has to belong to the same channel. */
  id?: string
  channel_id: string
  liveTime: string
  /** Seconds. */
  duration: number
  title: {
    name: string
    jp_name?: string | null
    link: string
    thumbnail?: string | null
    placeholderType: PlaceholderType
    certainty: PlaceholderCertainty
    credits: PlaceholderCredits
  }
}

/** Only for a draft without issues. */
export function buildPlaceholder(
  draft: PlaceholderDraft,
  credits: PlaceholderCredits,
  id?: string
): PlaceholderWrite {
  // An update keeps any field it isn't sent, so clearing one takes a null. Not
  // "", which other clients would show as the title.
  const empty = id ? null : undefined
  return {
    id,
    channel_id: draft.channel!.id,
    liveTime: new Date(draftStart(draft)!).toISOString(),
    duration: Math.round(Number(draft.minutes) * 60),
    title: {
      name: draft.title.trim(),
      jp_name: draft.jpTitle.trim() || empty,
      link: normalizeLink(draft.link)!,
      thumbnail: normalizeLink(draft.thumbnail) || empty,
      placeholderType: draft.type,
      certainty: draft.certainty,
      credits,
    },
  }
}

export type SaveResult =
  | { kind: "saved"; id: string }
  /** Another entry of the channel is already there. */
  | { kind: "clash"; video: Video }
  | { kind: "refused"; message: string }

/** The server's own words, without its Discord markup. */
export function serverMessage(text: string): string {
  return /^\s*</.test(text)
    ? ""
    : text.replace(/^Error:\s*/, "").replace(/:x:\s*|\*\*/g, "")
}

/** Refusals come back with status 200 too, as an object or as plain text. */
export function readSaveResponse(data: unknown): SaveResult {
  if (Array.isArray(data) && typeof data[0]?.id === "string")
    return { kind: "saved", id: data[0].id }
  const { placeholder, error } = (
    data && typeof data === "object" ? data : {}
  ) as { placeholder?: Video; error?: string }
  if (placeholder?.id) return { kind: "clash", video: placeholder }
  return {
    kind: "refused",
    message: serverMessage(typeof data === "string" ? data : (error ?? "")),
  }
}

/** The draft as the video the feeds will show. */
export function draftVideo(
  draft: PlaceholderDraft,
  channel: ChannelSummary,
  id: string,
  credits?: PlaceholderCredits
): Video {
  const start = draftStart(draft)
  const time = start === null ? null : new Date(start).toISOString()
  return {
    id,
    type: "placeholder",
    status: "upcoming",
    title: draft.title.trim(),
    jp_name: draft.jpTitle.trim() || null,
    channel,
    channel_id: channel.id,
    link: normalizeLink(draft.link) || null,
    thumbnail: normalizeLink(draft.thumbnail) || null,
    placeholderType: draft.type,
    certainty: draft.certainty,
    duration: Math.round(Number(draft.minutes) * 60) || null,
    start_scheduled: time,
    available_at: time,
    credits,
  }
}

export function draftFromVideo(
  video: Video,
  timeZone: string
): PlaceholderDraft {
  const start = new Date(
    video.start_scheduled ?? video.available_at ?? Date.now()
  ).getTime()
  const minutes = (wallTime(start, timeZone) % DAY) / MINUTE
  return {
    channel: video.channel,
    type: video.placeholderType ?? "event",
    title: video.title ?? "",
    jpTitle: video.jp_name ?? "",
    link: video.link ?? "",
    thumbnail: video.thumbnail ?? "",
    certainty: video.certainty === "certain" ? "certain" : "likely",
    day: zonedDay(start, timeZone),
    clock: clockText(minutes),
    timeZone,
    minutes: String(video.duration ? Math.round(video.duration / 60) : 60),
  }
}

/** What the Discord bot's signed link says about whoever asked for it. */
export interface PlaceholderInvite {
  token: string
  user: string
  /** The Discord server's id, and an invite code to it. */
  server: string
  link: string
  /** Epoch milliseconds. */
  expires: number
}

/** Reads a link's token. Only the server can tell whether it is genuine. */
export function readInvite(token: string | null): PlaceholderInvite | null {
  if (!token) return null
  try {
    const payload = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")
    const bytes = Uint8Array.from(atob(payload), (c) => c.charCodeAt(0))
    const { user, name, link, exp } = JSON.parse(
      new TextDecoder().decode(bytes)
    )
    return user && name && link && exp
      ? { token, user, server: name, link, expires: exp * 1000 }
      : null
  } catch {
    return null
  }
}
