/** What the Regex Lab holds, and how it travels in the URL. */
import type {
  RegexTestRequest,
  TestView,
  TopicRules,
  VideoKind,
} from "./types.ts"

/** Clips are left out because topics are never assessed on them. */
export const VIDEO_KINDS: readonly VideoKind[] = ["stream", "placeholder"]
export const TEST_VIEWS: readonly TestView[] = [
  "all",
  "untagged",
  "same",
  "other",
  "gained",
  "lost",
]
export const SINCE_OPTIONS = [
  { value: "30", label: "30 days" },
  { value: "90", label: "90 days" },
  { value: "365", label: "1 year" },
  { value: "all", label: "All time" },
] as const
export type Since = (typeof SINCE_OPTIONS)[number]["value"]

export interface LabDraft {
  topic: string | null
  /** Null follows the topic's saved regex. */
  pattern: string | null
  /** Undefined follows the topic's saved significance. */
  significance?: number | null
  org: string
  types: VideoKind[]
  since: Since
  manual: boolean
  view: TestView
}

export const DEFAULT_DRAFT: LabDraft = {
  topic: null,
  pattern: null,
  org: "",
  types: ["stream", "placeholder"],
  since: "all",
  manual: false,
  view: "all",
}

export function readDraft(params: URLSearchParams): LabDraft {
  const types = params
    .get("type")
    ?.split(",")
    .filter((type): type is VideoKind =>
      VIDEO_KINDS.includes(type as VideoKind)
    )
  return {
    topic: params.get("topic") || null,
    pattern: params.get("pattern"),
    org: params.get("org") ?? "",
    types: types?.length ? types : DEFAULT_DRAFT.types,
    since:
      SINCE_OPTIONS.find((option) => option.value === params.get("since"))
        ?.value ?? DEFAULT_DRAFT.since,
    manual: params.get("manual") === "1",
    view:
      TEST_VIEWS.find((view) => view === params.get("view")) ??
      DEFAULT_DRAFT.view,
  }
}

/** Defaults are left out so an untouched Lab has a clean address. */
export function writeDraft(draft: LabDraft): URLSearchParams {
  const params = new URLSearchParams()
  if (draft.topic) params.set("topic", draft.topic)
  if (draft.org) params.set("org", draft.org)
  if (draft.types.join() !== DEFAULT_DRAFT.types.join())
    params.set("type", draft.types.join())
  if (draft.since !== DEFAULT_DRAFT.since) params.set("since", draft.since)
  if (draft.manual) params.set("manual", "1")
  if (draft.view !== DEFAULT_DRAFT.view) params.set("view", draft.view)
  if (draft.pattern !== null) params.set("pattern", draft.pattern)
  return params
}

export function draftRules(
  draft: LabDraft,
  saved: TopicRules | undefined
): { pattern: string; significance: number | null } {
  return {
    pattern: draft.pattern ?? saved?.regex_hint ?? "",
    significance:
      draft.significance === undefined
        ? (saved?.significance ?? null)
        : draft.significance,
  }
}

export function sinceDate(since: Since, now: number): string | null {
  if (since === "all") return null
  return new Date(now - Number(since) * 86_400_000).toISOString().slice(0, 10)
}

export interface TestSamples {
  match: string
  reject: string
}

export function sampleLines(samples: TestSamples) {
  const lines = (text: string, expected: boolean) =>
    text
      .split("\n")
      .map((title) => title.trim())
      .filter(Boolean)
      .map((title) => ({ title, expected }))
  return [...lines(samples.match, true), ...lines(samples.reject, false)].slice(
    0,
    50
  )
}

export function testRequest(
  draft: LabDraft,
  saved: TopicRules | undefined,
  samples: TestSamples,
  now: number
): RegexTestRequest {
  const { pattern, significance } = draftRules(draft, saved)
  return {
    pattern,
    topic_id: draft.topic,
    significance: draft.topic ? significance : null,
    org: draft.org || undefined,
    types: draft.types,
    since: sinceDate(draft.since, now),
    manual: draft.manual,
    samples: sampleLines(samples).map((sample) => sample.title),
  }
}
