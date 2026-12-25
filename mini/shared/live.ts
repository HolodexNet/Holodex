/**
 * The one public data contract of holodex-mini. The updater worker writes it
 * to R2, the site worker serves it at LIVE_PATH, and the SPA reads it.
 * Keep it small: it is fetched by every open tab once per update interval.
 */

/** R2 object key of the public file. */
export const LIVE_OBJECT_KEY = "live.json"
/** R2 object key of the updater's private bookkeeping; never served. */
export const STATE_OBJECT_KEY = "state.json"
/** The only data endpoint the site worker exposes. */
export const LIVE_PATH = "/api/live.json"

/**
 * customMetadata the updater sets on the live.json object (string values, as
 * R2 requires), so the site worker can pick cache lifetimes without parsing
 * the body.
 */
export interface LiveObjectMetadata {
  /** Epoch ms, same as LiveData.updatedAt. */
  updatedAt: string
  /** Same as LiveData.intervalSec. */
  intervalSec: string
}

/** Display branch of a channel; the home page filters on it. */
export type Group =
  "jp" | "en" | "id" | "devis" | "stars" | "stars_en" | "official"

export interface LiveChannel {
  /** YouTube channel id (UC...). */
  id: string
  /** English display name, e.g. "Shirakami Fubuki". */
  name: string
  /** YouTube avatar URL (~88px), when the updater has fetched it. */
  photo?: string
  group: Group
}

export type LiveStatus = "live" | "upcoming"

export interface LiveVideo {
  /** YouTube video id (11 chars). */
  id: string
  title: string
  channelId: string
  status: LiveStatus
  /** Epoch ms of the scheduled start, when YouTube has one. */
  scheduledAt?: number
  /** Epoch ms of the actual start; set once live. */
  startedAt?: number
  /** Concurrent viewers; live only, absent when hidden by the channel. */
  viewers?: number
}

export interface LiveData {
  version: 1
  /** Epoch ms of the last successful refresh. */
  updatedAt: number
  /** How often the updater runs, so clients can poll right after it. */
  intervalSec: number
  /** Only the channels referenced by `videos`. */
  channels: Record<string, LiveChannel>
  /**
   * Live streams first (most viewers first), then upcoming ones by scheduled
   * time. Upcoming is limited to the next 7 days; free-chat frames are left out.
   */
  videos: LiveVideo[]
}
