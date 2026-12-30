import { useQuery } from "@tanstack/react-query"

import { api } from "@/lib/api"
import { pollEvery, queryClient } from "@/lib/queries"
import type { TlVideoUpdate } from "@/lib/tldex/messages"
import type { Video } from "@/lib/types"
import { useSettings } from "@/stores/settings"
import { findVideo } from "./related"

export const isOnAir = (video: Pick<Video, "status"> | undefined) =>
  video?.status === "live" || video?.status === "upcoming"

/** Queries whose results a viewer may well have clicked through from. */
const SEEN_IN = [
  "saved-playlist",
  "video",
  "live",
  "videos",
  "search",
  "channel-videos",
]

/** Enough to show the page with while the rest of the video loads. */
function seenVideo(id: string): Video | undefined {
  for (const prefix of SEEN_IN)
    for (const [, data] of queryClient.getQueriesData({ queryKey: [prefix] })) {
      const video = findVideo(data, id)
      if (video) return video
    }
  return undefined
}

export function useWatchVideo(id: string) {
  const clipLangs = useSettings((s) => s.clipLangs)
  return useQuery({
    queryKey: ["video", id, clipLangs],
    queryFn: ({ signal }) => api.watchVideo(id, clipLangs, signal),
    placeholderData: () => seenVideo(id),
    // Viewer counts, and streams that start or end while the page is open.
    refetchInterval: (query) =>
      isOnAir(query.state.data) && pollEvery(60_000)(),
  })
}

/** News from the translation room, which hears of it before the next poll. */
export function applyStreamUpdate(id: string, update: TlVideoUpdate) {
  queryClient.setQueriesData<Video>({ queryKey: ["video", id] }, (video) => {
    if (!video) return video
    const { status, live_viewers, start_actual } = update
    return {
      ...video,
      ...(status ? { status } : {}),
      ...(live_viewers != null ? { live_viewers } : {}),
      ...(typeof start_actual === "string" ? { start_actual } : {}),
    }
  })
}
