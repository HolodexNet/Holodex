/** Formatting shared by the home page and the multiview picker. */

export const thumbnailUrl = (videoId: string, size: "mq" | "hq" = "mq") =>
  `https://i.ytimg.com/vi/${videoId}/${size}default.jpg`

export const youtubeWatchUrl = (videoId: string) =>
  `https://www.youtube.com/watch?v=${videoId}`

const compact = new Intl.NumberFormat(undefined, {
  notation: "compact",
  maximumFractionDigits: 1,
})

export const formatViewers = (viewers: number) => compact.format(viewers)

/** "1h 20m", "45m", "2d 3h"; minutes are the smallest unit. */
export function formatDuration(ms: number): string {
  const minutes = Math.max(0, Math.round(Math.abs(ms) / 60_000))
  const days = Math.floor(minutes / 1440)
  const hours = Math.floor((minutes % 1440) / 60)
  const mins = minutes % 60
  if (days) return hours ? `${days}d ${hours}h` : `${days}d`
  if (hours) return mins ? `${hours}h ${mins}m` : `${hours}h`
  return `${mins}m`
}

const clock = new Intl.DateTimeFormat(undefined, {
  hour: "numeric",
  minute: "2-digit",
})
const day = new Intl.DateTimeFormat(undefined, {
  weekday: "short",
  month: "short",
  day: "numeric",
})

export const formatClock = (epochMs: number) => clock.format(epochMs)

/** "Today", "Tomorrow" or "Sat, Dec 20" in the viewer's time zone. */
export function formatDay(epochMs: number, now = Date.now()): string {
  const startOf = (ms: number) => new Date(ms).setHours(0, 0, 0, 0)
  const diff = Math.round((startOf(epochMs) - startOf(now)) / 86_400_000)
  if (diff === 0) return "Today"
  if (diff === 1) return "Tomorrow"
  if (diff === -1) return "Yesterday"
  return day.format(epochMs)
}
