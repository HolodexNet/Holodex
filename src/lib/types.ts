/**
 * Wire types for the Holodex API. The backend is permissive about what it
 * omits, so almost everything beyond the identifiers is optional.
 * See dev-docs-handoff/conventions.md.
 */

export type WireDate = string | number

export type ChannelType = "vtuber" | "subber" | "external"
export type VideoType = "stream" | "clip" | "placeholder" | "legacy-placeholder"
export type VideoStatus = "new" | "live" | "upcoming" | "past" | "missing"

export interface ChannelSummary {
  id: string
  name: string
  english_name?: string | null
  type?: ChannelType
  org?: string | null
  suborg?: string | null
  group?: string | null
  photo?: string | null
}

export interface FavoriteChannel extends ChannelSummary {
  twitter?: string | null
  inactive?: boolean | null
  subscriber_count?: number | string | null
  video_count?: number | string | null
  clip_count?: number | string | null
}

/** Directory and detail payloads; absent metadata must not become zero stats. */
export interface Channel extends FavoriteChannel {
  description?: string | null
  banner?: string | null
  twitch?: string | null
  view_count?: number | string | null
  lang?: string | null
  published_at?: string | null
  top_topics?: string[] | null
  yt_handle?: string[] | string | null
}

export interface VideoRef {
  id: string
  title?: string
  type?: VideoType
  status?: VideoStatus
  lang?: string | null
  available_at?: WireDate
  channel?: Partial<ChannelSummary>
}

export interface VideoComment {
  comment_key: string
  message: string
}

/** A song as its video lists it, leaving out whose video that is. */
export interface VideoSong {
  id?: string
  name: string
  original_artist?: string | null
  /** Seconds. */
  start: number
  end: number
  art?: string | null
}

export interface Video {
  id: string
  title?: string | null
  type: VideoType
  status: VideoStatus
  channel: ChannelSummary
  channel_id?: string
  topic_id?: string | null
  lang?: string | null
  available_at?: WireDate | null
  published_at?: WireDate | null
  duration?: number | null
  songcount?: number | null
  start_scheduled?: WireDate | null
  start_actual?: WireDate | null
  end_actual?: WireDate | null
  live_viewers?: number | null
  recent_live_tls?: string[] | null
  live_tl_count?: Record<string, number> | null
  mentions?: ChannelSummary[] | null
  clips?: VideoRef[] | number | null
  sources?: VideoRef[] | null
  simulcasts?: VideoRef[] | null
  refers?: VideoRef[] | null
  same_source_clips?: VideoRef[] | null
  songs?: VideoSong[] | null
  description?: string | null
  comments?: VideoComment[] | null

  // Optional remote thumbnail (also used by Twitch streams).
  thumbnail?: string | null

  // Compatibility metadata for external streams and placeholders.
  jp_name?: string | null
  link?: string | null
  certainty?: PlaceholderCertainty | null
  placeholderType?: PlaceholderType | null
  credits?: PlaceholderCredits | null
}

export type PlaceholderType =
  "scheduled-yt-stream" | "external-stream" | "event"
export type PlaceholderCertainty = "certain" | "likely"

export interface PlaceholderCredit {
  /** From Discord, the server's id. */
  name?: string
  user?: string
  /** From Discord, the server's invite code. */
  link?: string
}

export interface PlaceholderCredits {
  discord?: PlaceholderCredit
  datasource?: PlaceholderCredit
  bot?: PlaceholderCredit
  editor?: PlaceholderCredit
}

/** A saved video playlist; unrelated to Musicdex's song playlists. */
export interface SavedPlaylistSummary {
  id: number
  name: string
  user_id: string | number
  updated_at: string
  /** Only the first four; `null` when the playlist is empty. */
  video_ids?: string[] | null
  /** Older servers leave this out. */
  video_count?: number
}

export interface SavedPlaylist {
  id: number
  name: string
  user_id: string | number
  videos: Video[]
}

export interface Org {
  name: string
  short?: string | null
  name_jp?: string | null
  /** Channel id whose avatar stands in for the organization. */
  icon?: string | null
}

export interface User {
  id: string | number
  username: string
  role: "user" | "editor" | "admin"
  api_key?: string | null
  contribution_count?: number | string
  google_id?: string | null
  discord_id?: string | null
  twitter_id?: string | null
}

export interface V3VideoList {
  approximateTotal?: number
  items: Video[]
  nextPage?: string
}

export interface AutocompleteChannel {
  id: string
  name: string
  english_name?: string | null
  org?: string | null
  type?: ChannelType
  inactive?: boolean
}

export interface AutocompleteResult {
  vtuber?: AutocompleteChannel[]
  any_channel?: AutocompleteChannel[]
  topic?: { id: string }[]
}

/** Catalog totals from /statics/stats.json, regenerated daily. */
export interface SiteStats {
  /** Epoch milliseconds. */
  generatedAt?: number
  statistics?: {
    channelCount?: { vtuber?: number; subber?: number }
    monthlyChannels?: { vtuber?: number; subber?: number }
    totalVideos?: { count?: number }
    dailyVideos?: { count?: number }
    totalSongs?: { count?: number }
  }
}

export interface StaticChannel {
  id: string
  name: string
  english_name?: string | null
  org?: string | null
  suborg?: string | null
  twitter?: string | null
  twitch?: string | null
}
