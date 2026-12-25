import { videoSource } from "../video-source.ts"
import type { Video, WireDate } from "../types.ts"

/**
 * Spreadsheets run cells that start with these as formulas, so a title such as
 * "-歌枠-" shows up as an error, and a hostile one could do worse.
 */
const FORMULA_START = /^[=+\-@\t\r]/

function cell(value: string | number): string {
  if (typeof value === "number") return String(value)
  const text = FORMULA_START.test(value) ? `'${value}` : value
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text
}

/** `2026-12-24 09:30:00`, which spreadsheets recognize as a date. */
const utcDate = (time: WireDate) =>
  new Date(time).toISOString().slice(0, 19).replace("T", " ")

/** Always `h:mm:ss`: spreadsheets read `4:05` as four hours and five minutes. */
function duration(seconds: number): string {
  const pad = (n: number) => String(Math.floor(n)).padStart(2, "0")
  return `${Math.floor(seconds / 3600)}:${pad((seconds / 60) % 60)}:${pad(seconds % 60)}`
}

const COLUMNS: [
  header: string,
  value: (
    video: Video,
    context: { index: number; origin: string; title: string }
  ) => string | number,
][] = [
  ["#", (_, { index }) => index + 1],
  ["Title", (_, { title }) => title],
  ["Channel", (video) => video.channel.name],
  ["Channel (English)", (video) => video.channel.english_name ?? ""],
  ["Type", (video) => video.type],
  ["Topic", (video) => video.topic_id?.replaceAll("_", " ") ?? ""],
  [
    "Date (UTC)",
    (video) => (video.available_at ? utcDate(video.available_at) : ""),
  ],
  ["Duration", (video) => (video.duration ? duration(video.duration) : "")],
  ["Songs", (video) => video.songcount || ""],
  ["Holodex link", (video, { origin }) => `${origin}/watch/${video.id}`],
  ["Video link", (video) => videoSource(video).url ?? ""],
]

export function playlistCsv(
  videos: readonly Video[],
  {
    origin,
    title = (video) => video.title ?? "",
  }: { origin: string; title?: (video: Video) => string }
): string {
  const rows = [
    COLUMNS.map(([header]) => header),
    ...videos.map((video, index) =>
      COLUMNS.map(([, value]) =>
        value(video, { index, origin, title: title(video) })
      )
    ),
  ]
  // Without the byte order mark, Excel garbles anything that is not ASCII.
  return `\uFEFF${rows.map((row) => row.map(cell).join(",")).join("\r\n")}\r\n`
}

/** Drops the characters Windows refuses in file names. */
export const csvFileName = (name: string, date = new Date()) =>
  `${name.replace(/[<>:"/\\|?*\p{Cc}]/gu, " ").trim() || "playlist"} ${date.toISOString().slice(0, 10)}.csv`
