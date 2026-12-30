import type { Video } from "./types.ts"

/** The page's address, for a new placeholder or an existing one. */
export function placeholderPath(
  params: { id?: string; channel?: string; token?: string } = {}
): string {
  const query = new URLSearchParams(
    Object.entries(params).filter((entry): entry is [string, string] =>
      Boolean(entry[1])
    )
  ).toString()
  return query ? `/add_placeholder?${query}` : "/add_placeholder"
}

/** Whether the video is an entry this form can change, wherever it streams. */
export function isPlaceholderEntry(video: Pick<Video, "id" | "type">): boolean {
  return (
    (video.type === "placeholder" || video.type === "legacy-placeholder") &&
    !video.id.includes(":")
  )
}
