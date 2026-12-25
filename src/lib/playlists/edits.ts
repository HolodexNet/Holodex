import type { Video } from "../types.ts"

export interface PlaylistContent {
  name: string
  videos: Video[]
}

/**
 * A change to a saved playlist, kept as an intent rather than a finished list
 * so it can be replayed on whatever the server holds by the time it is saved.
 */
export type PlaylistEdit =
  | { type: "rename"; name: string }
  | { type: "add"; videos: readonly Video[] }
  | { type: "remove"; ids: readonly string[] }
  /** Videos that `ids` does not mention go last, in the order they were in. */
  | { type: "order"; ids: readonly string[] }

export function applyEdit(
  content: PlaylistContent,
  edit: PlaylistEdit
): PlaylistContent {
  const { name, videos } = content
  switch (edit.type) {
    case "rename":
      return { name: edit.name, videos }
    case "add":
      return { name, videos: uniqueVideos([...videos, ...edit.videos]) }
    case "remove": {
      const removed = new Set(edit.ids)
      return { name, videos: videos.filter((video) => !removed.has(video.id)) }
    }
    case "order": {
      const rank = new Map(edit.ids.map((id, index) => [id, index]))
      const position = (video: Video) => rank.get(video.id) ?? Infinity
      return {
        name,
        videos: [...videos].sort((a, b) =>
          position(a) === position(b) ? 0 : position(a) - position(b)
        ),
      }
    }
  }
}

function uniqueVideos(videos: readonly Video[]): Video[] {
  const seen = new Set<string>()
  return videos.filter((video) => !seen.has(video.id) && seen.add(video.id))
}

/** Placeholders stand for events and unannounced streams, and get replaced. */
export function isSavable(video: Pick<Video, "type">): boolean {
  return video.type !== "placeholder" && video.type !== "legacy-placeholder"
}

export function moveItem<T>(items: readonly T[], from: number, to: number) {
  const next = [...items]
  next.splice(to, 0, ...next.splice(from, 1))
  return next
}

export const PLAYLIST_SORTS = [
  "newest",
  "oldest",
  "longest",
  "shortest",
  "title",
  "channel",
] as const
export type PlaylistSort = (typeof PLAYLIST_SORTS)[number]

/** Videos without the date or length being sorted by always go last. */
export function sortVideos(
  videos: readonly Video[],
  sort: PlaylistSort,
  channelLabel: (video: Video) => string = (video) => video.channel.name
): Video[] {
  if (sort === "title" || sort === "channel") {
    const label =
      sort === "title" ? (video: Video) => video.title ?? "" : channelLabel
    return [...videos].sort((a, b) =>
      label(a).localeCompare(label(b), undefined, { numeric: true })
    )
  }
  const value = (video: Video) =>
    sort === "newest" || sort === "oldest"
      ? video.available_at && new Date(video.available_at).getTime()
      : video.duration
  const direction = sort === "newest" || sort === "longest" ? -1 : 1
  return [...videos].sort((a, b) => {
    const [left, right] = [value(a), value(b)]
    if (!left || !right) return Number(!left) - Number(!right)
    return (left - right) * direction
  })
}
