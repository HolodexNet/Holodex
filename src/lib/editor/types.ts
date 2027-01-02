/** The `/api/editor/*` contract; see dev-docs-handoff/editor-toolbox.md. */

export interface EditorTopic {
  id: string
  regex_hint: string | null
  significance: number | null
  count: number
}

export interface TopicRules {
  regex_hint: string | null
  significance: number | null
}

export interface TopicWrite extends TopicRules {
  /** What the editor loaded; the server answers 409 if it has since changed. */
  expected?: TopicRules
  create?: boolean
}

export type TestView = "all" | "untagged" | "same" | "other" | "gained" | "lost"

export type VideoKind = "stream" | "placeholder"

export interface RegexTestRequest {
  pattern: string
  topic_id?: string | null
  significance?: number | null
  org?: string
  types?: VideoKind[]
  since?: string | null
  /** Only videos whose topic a person set. */
  manual?: boolean
  view?: TestView
  limit?: number
  samples?: string[]
}

/** Offsets in Unicode code points, end exclusive. */
export interface Span {
  start: number
  end: number
}

export interface Candidate {
  topic_id: string
  significance: number | null
  bit_length: number
  strength: number
}

export interface TestRow {
  id: string
  title: string
  type: VideoKind
  channel: { id: string; name: string; english_name?: string | null }
  available_at: string | null
  current_topic_id: string | null
  /** A person set or cleared the topic, so it is no longer assigned automatically. */
  manual: boolean
  matches: Span[]
  winner_topic_id: string | null
  candidates: Candidate[]
}

export interface RegexTestResponse {
  /** The newest matches in the requested view. */
  rows: TestRow[]
  /** There are older matches than these; they are not counted. */
  has_more: boolean
  samples: Span[][]
  took_ms: number
}

export interface VideoTopic {
  id: string
  title: string | null
  type: string
  topic_id: string | null
  /** Who decided the topic, or that there is none. */
  set_by: "person" | "crawler" | "rules"
  /** What the topic rules pick from the title. */
  rules_topic_id: string | null
}

export interface VideoTopicsResponse {
  /** In the order they were asked for. */
  videos: VideoTopic[]
  not_found: string[]
}

export interface OpsResult {
  id: string
  status: "queued" | "not_found" | "failed"
  message?: string
}

export interface OpsResponse {
  results: OpsResult[]
}

/* Channel management (admin only). */

export type ChannelView = "vtuber" | "ungrouped" | "subber"
export type ChannelStatus = "all" | "active" | "inactive"
/** `group` is the order of the public channel list. */
export type ChannelSort = "name" | "subscribers" | "videos" | "added" | "group"

export interface EditorChannel {
  id: string
  type: "vtuber" | "subber"
  name: string | null
  english_name: string | null
  org: string | null
  /** A two-character code that orders the list, then the group's name. */
  suborg: string | null
  lang: string | null
  twitter: string | null
  twitch: string | null
  inactive: boolean | null
  photo: string | null
  banner: string | null
  yt_handle: string[] | null
  view_count: string | number | null
  video_count: string | number | null
  subscriber_count: string | number | null
  clip_count: string | number | null
  created_at: string | null
  updated_at: string | null
}

export interface ChannelListQuery {
  view: ChannelView
  q?: string
  org?: string
  status?: ChannelStatus
  sort?: ChannelSort
  order?: "asc" | "desc"
  offset?: number
  limit?: number
}

export interface ChannelList {
  channels: EditorChannel[]
  total: number
  /** Matches of the search in each tab, ignoring the other filters. */
  counts: Record<ChannelView, number>
}

export interface ChannelFields {
  english_name: string | null
  org: string | null
  suborg: string | null
  lang: string | null
  twitter: string | null
  twitch: string | null
  inactive: boolean
}

export interface ChannelPatch {
  changes: Partial<ChannelFields>
  /** What was loaded for those fields; the server answers 409 if it changed. */
  expected: Partial<ChannelFields>
}

export interface ChannelSaveResult {
  channel: EditorChannel
  retagged_videos: number
}

export interface OrgSummary {
  name: string
  count: number
}

export interface SuborgCode {
  code: string
  count: number
  /** How many of those are inactive. */
  inactive: number
}

export interface Suborg {
  /** Empty for a code without a name, which the site lists as "Other". */
  group: string
  min: string
  max: string
  count: number
  /** In list order. Members can differ, which orders them within the group. */
  codes: SuborgCode[]
}

/** Another YouTube channel whose videos are listed under a VTuber. */
export interface ExternalChannel {
  id: string
  /** Unknown until the channel is first crawled. */
  name: string | null
  english_name: string | null
  photo: string | null
  yt_handle: string[] | null
  inactive: boolean
  /** Videos from it that are listed under the VTuber. */
  videos: number
}

export interface ExternalChannels {
  externals: ExternalChannel[]
}
