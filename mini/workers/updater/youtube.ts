/** Pure helpers around YouTube Data API responses and errors. */

export interface ApiVideo {
  id: string
  snippet?: {
    channelId?: string
    title?: string
    liveBroadcastContent?: string
  }
  liveStreamingDetails?: {
    scheduledStartTime?: string
    actualStartTime?: string
    actualEndTime?: string
    /** The API sends this number as a string. */
    concurrentViewers?: string
  }
}

export const VIDEOS_FIELDS =
  "items(id,snippet(channelId,title,liveBroadcastContent),liveStreamingDetails(scheduledStartTime,actualStartTime,actualEndTime,concurrentViewers))"
export const CHANNELS_FIELDS = "items(id,snippet/thumbnails/default/url)"

export function videosUrl(ids: string[], key: string): string {
  const q = new URLSearchParams({
    part: "snippet,liveStreamingDetails",
    id: ids.join(","),
    maxResults: "50",
    fields: VIDEOS_FIELDS,
    key,
  })
  return `https://www.googleapis.com/youtube/v3/videos?${q}`
}

export function channelsUrl(ids: string[], key: string): string {
  const q = new URLSearchParams({
    part: "snippet",
    id: ids.join(","),
    maxResults: "50",
    fields: CHANNELS_FIELDS,
    key,
  })
  return `https://www.googleapis.com/youtube/v3/channels?${q}`
}

/**
 * Whether an error response means "this key is unusable, try the next one"
 * (quota exhausted or key rejected) rather than a problem with the request.
 */
export function shouldRotateKey(status: number, body: string): boolean {
  if (status !== 400 && status !== 403) return false
  return /quotaExceeded|dailyLimitExceeded|rateLimitExceeded|keyInvalid|API key not valid|accessNotConfigured/.test(
    body,
  )
}

export function parseVideoItems(json: unknown): ApiVideo[] {
  const items = (json as { items?: unknown } | null)?.items
  return Array.isArray(items) ? (items as ApiVideo[]) : []
}

/** channelId -> avatar URL. */
export function parsePhotos(json: unknown): Record<string, string> {
  const out: Record<string, string> = {}
  const items = (json as { items?: unknown } | null)?.items
  if (!Array.isArray(items)) return out
  for (const it of items) {
    const url = it?.snippet?.thumbnails?.default?.url
    if (typeof it?.id === "string" && typeof url === "string") out[it.id] = url
  }
  return out
}
