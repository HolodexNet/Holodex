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

export type VideoKind = "stream" | "clip" | "placeholder"

export interface RegexTestRequest {
  pattern: string
  topic_id?: string | null
  significance?: number | null
  org?: string
  types?: VideoKind[]
  since?: string | null
  view?: TestView
  limit?: number
  offset?: number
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
  matches: Span[]
  winner_topic_id: string | null
  candidates: Candidate[]
}

export interface RegexTestResponse {
  rows: TestRow[]
  counts: Record<TestView, number>
  samples: Span[][]
  took_ms: number
}

export interface OpsResult {
  id: string
  status: "queued" | "not_found" | "failed"
  message?: string
}

export interface OpsResponse {
  results: OpsResult[]
}
