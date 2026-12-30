import type { Video, VideoRef } from "../types.ts"
import { videoSource } from "../video-source.ts"

export type Relation =
  "simulcasts" | "clips" | "sources" | "same_source_clips" | "refers"

export interface RelatedGroup {
  relation: Relation
  videos: Video[]
}

/** Related videos come with less than a card shows, but a card needs a channel. */
function toVideo(ref: VideoRef): Video | null {
  const { channel } = ref
  if (!channel?.id) return null
  return {
    ...ref,
    type: ref.type ?? "stream",
    status: ref.status ?? "past",
    channel: { ...channel, id: channel.id, name: channel.name ?? channel.id },
  }
}

const time = (video: Video) => new Date(video.available_at ?? 0).getTime()

export interface RelatedOptions {
  clipLangs: readonly string[]
  blockedIds: ReadonlySet<string>
}

/** The videos connected to this one, by how, leaving out what is hidden. */
export function relatedGroups(
  video: Video,
  { clipLangs, blockedIds }: RelatedOptions
): RelatedGroup[] {
  const seen = new Set([video.id])
  const collect = (
    refs: readonly VideoRef[] | number | null | undefined,
    clips = false
  ) => {
    if (!Array.isArray(refs)) return []
    return (refs as VideoRef[]).flatMap((ref) => {
      const related = toVideo(ref)
      if (
        !related ||
        seen.has(related.id) ||
        related.status === "missing" ||
        blockedIds.has(related.channel.id) ||
        (clips &&
          !!related.lang &&
          clipLangs.length > 0 &&
          !clipLangs.includes(related.lang))
      )
        return []
      seen.add(related.id)
      return [related]
    })
  }
  const groups: RelatedGroup[] = [
    { relation: "simulcasts", videos: collect(video.simulcasts) },
    {
      relation: "clips",
      videos: collect(video.clips, true).sort((a, b) => time(b) - time(a)),
    },
    { relation: "sources", videos: collect(video.sources) },
    {
      relation: "same_source_clips",
      videos: collect(video.same_source_clips, true).slice(0, 10),
    },
    { relation: "refers", videos: collect(video.refers) },
  ]
  return groups.filter((group) => group.videos.length > 0)
}

const CONTAINERS = [
  "pages",
  "items",
  "videos",
  "simulcasts",
  "clips",
  "sources",
  "same_source_clips",
  "refers",
]

/** Looks for a video in whatever some page has already loaded. */
export function findVideo(data: unknown, id: string): Video | undefined {
  if (!data || typeof data !== "object") return undefined
  if (Array.isArray(data)) {
    for (const item of data) {
      const found = findVideo(item, id)
      if (found) return found
    }
    return undefined
  }
  const node = data as Record<string, unknown>
  if (node.id === id && node.type && node.status) {
    const video = toVideo(node as unknown as VideoRef)
    if (video) return video
  }
  for (const key of CONTAINERS) {
    const found = findVideo(node[key], id)
    if (found) return found
  }
  return undefined
}

const canFollow = (video: Video) =>
  video.status !== "missing" &&
  video.status !== "upcoming" &&
  videoSource(video).provider !== "external"

/** The neighbours in a playlist, skipping whatever would not play. */
export function playlistNeighbours(videos: readonly Video[], id: string) {
  const index = videos.findIndex((video) => video.id === id)
  if (index < 0) return { index, previous: undefined, next: undefined }
  return {
    index,
    previous: videos.slice(0, index).findLast(canFollow),
    next: videos.slice(index + 1).find(canFollow),
  }
}
