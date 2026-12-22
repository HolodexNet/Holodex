/**
 * Development-only fixtures behind `?mock=1`, until holoapi has the routes. The
 * pattern is never evaluated: every run returns the same videos, matched on the
 * literal words below. A pattern containing `((` is rejected, one containing
 * `timeout` times out, and saving `singing` conflicts once.
 */
import { ApiError } from "@/lib/api"
import type {
  EditorTopic,
  OpsResponse,
  RegexTestRequest,
  RegexTestResponse,
  Span,
  TestRow,
  TestView,
  TopicWrite,
} from "@/lib/editor/types"

const KEYWORDS = ["メン限", "member", "メンバー限定"]

const topics: EditorTopic[] = [
  {
    id: "membersonly",
    regex_hint: "メン限|メンバー限定|member",
    significance: 5,
    count: 8123,
  },
  {
    id: "singing",
    regex_hint: "歌枠|karaoke|sing",
    significance: 3,
    count: 41211,
  },
  { id: "Minecraft", regex_hint: null, significance: 2, count: 30422 },
]

let conflicted = false

const TITLES = [
  "【メン限】まったり雑談 #12",
  "🎤✨【メンバー限定】歌枠アーカイブ",
  "[Member Only] late night chat",
  "🔥🔥 members karaoke night 🔥🔥",
  "【Minecraft】メン限で建築する",
]

const videos = Array.from({ length: 90 }, (_, index) => {
  const current = [null, "membersonly", "singing", "membersonly"][index % 4]
  return {
    id: `mock${String(index).padStart(7, "0")}`,
    title: `${TITLES[index % TITLES.length]} (${index + 1})`,
    type: index % 7 === 0 ? ("clip" as const) : ("stream" as const),
    channel: { id: "UCmock", name: "モックチャンネル", english_name: "Mock" },
    available_at: new Date(Date.now() - index * 86_400_000).toISOString(),
    current_topic_id: current,
  }
})

function spans(title: string): Span[] {
  const lower = title.toLowerCase()
  return KEYWORDS.flatMap((word) => {
    const at = lower.indexOf(word)
    if (at < 0) return []
    const start = Array.from(title.slice(0, at)).length
    return [{ start, end: start + Array.from(word).length }]
  })
}

function wait(signal?: AbortSignal, ms = 500) {
  return new Promise<void>((resolve, reject) => {
    const timer = setTimeout(resolve, ms)
    signal?.addEventListener("abort", () => {
      clearTimeout(timer)
      reject(signal.reason)
    })
  })
}

function rows(request: RegexTestRequest): (TestRow & { views: TestView[] })[] {
  const topic = request.topic_id
  return videos
    .filter((video) => request.types?.includes(video.type) ?? true)
    .map((video, index) => {
      const lost = !!topic && index % 23 === 11
      const beaten = video.title.includes("歌") && topic !== "singing"
      const winner = !topic ? null : beaten ? "singing" : topic
      const views: TestView[] = lost ? ["lost"] : ["all"]
      if (!lost) {
        if (video.current_topic_id === null) views.push("untagged")
        if (topic)
          views.push(video.current_topic_id === topic ? "same" : "other")
        if (topic && index % 17 === 3) views.push("gained")
      }
      return {
        ...video,
        views,
        matches: lost ? [] : spans(video.title),
        winner_topic_id: lost ? null : winner,
        candidates:
          !topic || lost
            ? []
            : [
                ...(beaten
                  ? [
                      {
                        topic_id: "singing",
                        significance: 3,
                        bit_length: 48,
                        strength: 0.82,
                      },
                    ]
                  : []),
                {
                  topic_id: topic,
                  significance: request.significance ?? null,
                  bit_length: 72,
                  strength: 0.64,
                },
              ],
      }
    })
}

function ops(ids: string[]): OpsResponse {
  return {
    results: ids.map((id, index) =>
      index % 5 === 4
        ? { id, status: "failed", message: "Crawler is busy" }
        : index % 7 === 6
          ? { id, status: "not_found", message: "No such item" }
          : { id, status: "queued" }
    ),
  }
}

export const mockApi = {
  async topics(signal?: AbortSignal) {
    await wait(signal, 200)
    return topics.map((topic) => ({ ...topic }))
  },

  async saveTopic(id: string, body: TopicWrite) {
    await wait()
    let topic = topics.find((entry) => entry.id === id)
    if (id === "singing" && !conflicted && topic) {
      conflicted = true
      topic.regex_hint = "歌枠|karaoke|sing|うたう"
      throw new ApiError(409, "This topic changed", undefined, {
        message: "This topic changed",
        current: { ...topic },
      })
    }
    if (!topic) {
      topic = { id, regex_hint: null, significance: null, count: 0 }
      topics.push(topic)
    }
    topic.regex_hint = body.regex_hint
    topic.significance = body.significance
    return { ...topic }
  },

  async testRegex(
    request: RegexTestRequest,
    signal?: AbortSignal
  ): Promise<RegexTestResponse> {
    await wait(signal)
    if (request.pattern.includes("(("))
      throw new ApiError(
        400,
        "invalid regular expression: parentheses () not balanced"
      )
    if (request.pattern.includes("timeout"))
      throw new ApiError(504, "canceling statement due to statement timeout")
    const all = rows(request)
    const view = request.view ?? "all"
    const counts = Object.fromEntries(
      (["all", "untagged", "same", "other", "gained", "lost"] as const).map(
        (name) => [name, all.filter((row) => row.views.includes(name)).length]
      )
    ) as RegexTestResponse["counts"]
    const offset = request.offset ?? 0
    return {
      rows: all
        .filter((row) => row.views.includes(view))
        .slice(offset, offset + (request.limit ?? 40)),
      counts,
      samples: (request.samples ?? []).map(spans),
      took_ms: 128,
    }
  },

  async refreshVideos(ids: string[], signal?: AbortSignal) {
    await wait(signal)
    return ops(ids)
  },

  async recrawlChannels(ids: string[], signal?: AbortSignal) {
    await wait(signal)
    return ops(ids)
  },

  async setTopics(
    plan: { videoIds: readonly string[]; topicId: string | null },
    signal: AbortSignal
  ) {
    await wait(signal)
    const updated: string[] = []
    const skipped: string[] = []
    for (const id of plan.videoIds) {
      const video = videos.find((entry) => entry.id === id)
      if (!video || id.endsWith("13")) skipped.push(id)
      else {
        video.current_topic_id = plan.topicId
        updated.push(id)
      }
    }
    return { updated_video_ids: updated, skipped_video_ids: skipped }
  },
}
