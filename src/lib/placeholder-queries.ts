import { useQuery } from "@tanstack/react-query"

import { api } from "@/lib/api"
import { ALL_VTUBERS } from "@/lib/consts"
import { FEED_HORIZON_MS } from "@/lib/placeholder"
import { queryClient } from "@/lib/queries"
import type { FavoriteChannel, Video } from "@/lib/types"

const scheduleKey = (channelId?: string) => ["channel-schedule", channelId]

/** Everything the channel has live or coming up, however far ahead. */
export function useChannelSchedule(channelId?: string) {
  return useQuery({
    queryKey: scheduleKey(channelId),
    queryFn: ({ signal }) => api.channelSchedule(channelId!, signal),
    enabled: !!channelId,
    staleTime: 3 * 60_000,
  })
}

export function usePlaceholder(id: string | null) {
  return useQuery({
    queryKey: ["placeholder", id],
    queryFn: ({ signal }) => api.placeholder(id!, signal),
    enabled: !!id,
    // An open form is not to be swapped for a newer copy.
    staleTime: Infinity,
    gcTime: 0,
  })
}

export function useDiscordServerName(invite?: string) {
  return useQuery({
    queryKey: ["discord-server", invite],
    queryFn: ({ signal }) => api.discordServerName(invite!, signal),
    enabled: !!invite,
    staleTime: Infinity,
    retry: false,
  })
}

const startOf = (video: Video) =>
  new Date(video.start_scheduled ?? video.available_at ?? 0).getTime()

function withVideo(list: Video[], video: Video): Video[] {
  const previous = list.find((v) => v.id === video.id)
  return [
    ...list.filter((v) => v.id !== video.id),
    { ...previous, ...video },
  ].sort((a, b) => startOf(a) - startOf(b))
}

const without = (list: Video[] | undefined, id: string) =>
  list?.filter((video) => video.id !== id)

/** The live queries, each with whether it would list the channel's streams. */
function liveFeeds(channel: Video["channel"]) {
  return queryClient
    .getQueriesData<Video[]>({ queryKey: ["live"] })
    .map(([key]) => {
      const [, kind, owner] = key
      return {
        key,
        lists:
          kind === "org"
            ? owner === ALL_VTUBERS || owner === channel.org
            : !!queryClient
                .getQueryData<FavoriteChannel[]>(["favorites", owner])
                ?.some((favorite) => favorite.id === channel.id),
      }
    })
}

/**
 * Shows a saved placeholder in the schedules that are already loaded. The
 * server's lists lag behind, so asking for them again would leave it out.
 */
export function showPlaceholder(video: Video) {
  queryClient.setQueryData<Video[]>(
    scheduleKey(video.channel.id),
    (list) => list && withVideo(list, video)
  )
  const soon = startOf(video) - Date.now() < FEED_HORIZON_MS
  for (const { key, lists } of liveFeeds(video.channel))
    queryClient.setQueryData<Video[]>(key, (list) =>
      list && lists && soon ? withVideo(list, video) : without(list, video.id)
    )
}

export async function deletePlaceholder(video: Video) {
  await api.deletePlaceholder(video.id)
  for (const queryKey of [["live"], ["channel-schedule"]])
    queryClient.setQueriesData<Video[]>({ queryKey }, (list) =>
      without(list, video.id)
    )
}
