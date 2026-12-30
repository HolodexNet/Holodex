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
