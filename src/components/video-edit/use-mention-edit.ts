import { useMemo, useState } from "react"
import { useMutation, useQuery } from "@tanstack/react-query"
import { toast } from "sonner"

import { useDebounced } from "@/hooks/use-debounced"
import { api } from "@/lib/api"
import { reconcileVideoEdits } from "@/lib/curation-cache"
import { useT } from "@/lib/i18n"
import { can } from "@/lib/permissions"
import { queryClient } from "@/lib/queries"
import type { ChannelSummary, Video } from "@/lib/types"
import { channelName } from "@/lib/video"
import { suggestMentions } from "@/lib/video-edit/suggestions"
import { useAuth } from "@/stores/auth"
import { useSettings } from "@/stores/settings"
import { useVideoEditPrefs } from "@/stores/video-edit"

const WRITE_TIMEOUT_MS = 20_000

export type MentionEdit = ReturnType<typeof useMentionEdit>

/** One video's participants, and everything needed to change them. */
export function useMentionEdit(
  video: Video,
  /** A removal the server turned down, as the mention was someone else's. */
  onRefused?: (channel: ChannelSummary) => void
) {
  const { t } = useT()
  const user = useAuth((state) => state.user)
  const preferEnglish = useSettings((state) => state.useEnglishName)
  const recent = useVideoEditPrefs((state) => state.recentMentions)
  const [input, setInput] = useState("")
  // The server won't say who added a mention until a removal fails, so remember
  // those it has refused and those this person has just added.
  const [refused, setRefused] = useState<ReadonlySet<string>>(new Set())
  const canAdd = can(user, "mention.add")
  const mentionsKey = ["video-mentions", video.id]

  const query = useQuery({
    queryKey: mentionsKey,
    queryFn: ({ signal }) => api.curation.videoMentions(video.id, signal),
    staleTime: 30_000,
    retry: false,
  })
  const typed = useDebounced(input.trim(), 250)
  const search = useQuery({
    queryKey: ["autocomplete", typed],
    queryFn: ({ signal }) => api.autocomplete(typed, signal),
    enabled: typed.length >= 2,
    staleTime: 5 * 60_000,
    placeholderData: (previous) => previous,
  })
  const org = video.channel.org
  const orgChannels = useQuery({
    queryKey: ["org-channel-names", org],
    queryFn: ({ signal }) =>
      api.channels(
        {
          org: org!,
          sort: "suborg",
          order: "asc",
          limit: 100,
          offset: 0,
          type: "vtuber",
        },
        signal
      ),
    enabled: canAdd && !!org,
    staleTime: 60 * 60_000,
    retry: false,
  })

  const mentions = useMemo(() => {
    const known = video.mentions ?? []
    if (!query.data) return known
    // The server lists them in no particular order, so keep the one on screen.
    const order = new Map(known.map((channel, index) => [channel.id, index]))
    const place = (channel: ChannelSummary) =>
      order.get(channel.id) ?? order.size
    return [...query.data].sort((a, b) => place(a) - place(b))
  }, [query.data, video.mentions])
  const present = useMemo(
    () => new Set(mentions.map((channel) => channel.id)),
    [mentions]
  )
  const label = (channel: Pick<ChannelSummary, "name" | "english_name">) =>
    channelName(channel, preferEnglish)
  const results = (typed.length >= 2 ? (search.data?.vtuber ?? []) : []).filter(
    (channel) => channel.id !== video.channel.id && !present.has(channel.id)
  )
  // Offered all at once, so that nothing moves under the pointer.
  const settled = canAdd && query.isSuccess && !orgChannels.isLoading
  const suggestions = useMemo(() => {
    if (!settled) return []
    const named = suggestMentions(video, orgChannels.data ?? [], present)
    const recents = recent.filter(
      (channel) =>
        channel.id !== video.channel.id &&
        !present.has(channel.id) &&
        !named.some((other) => other.id === channel.id)
    )
    return [...named, ...recents].slice(0, 8)
  }, [settled, video, orgChannels.data, present, recent])

  const add = useMutation({
    mutationFn: (channel: ChannelSummary) =>
      api.curation.addMention(
        video.id,
        channel.id,
        AbortSignal.timeout(WRITE_TIMEOUT_MS)
      ),
    onMutate: (channel) => {
      queryClient.setQueryData<ChannelSummary[]>(mentionsKey, (list) => [
        ...(list ?? mentions).filter((item) => item.id !== channel.id),
        channel,
      ])
    },
    onSuccess: (_result, channel) => {
      useVideoEditPrefs.getState().rememberMention(channel)
      reconcileVideoEdits({ [video.id]: { addMentions: [channel] } })
      setRefused((set) => {
        const next = new Set(set)
        next.delete(channel.id)
        return next
      })
    },
    onError: (_error, channel) => {
      queryClient.setQueryData<ChannelSummary[]>(mentionsKey, (list) =>
        (list ?? []).filter((item) => item.id !== channel.id)
      )
      toast.error(t("curation.errors.rejected"))
    },
  })

  const remove = useMutation({
    mutationFn: (channel: ChannelSummary) =>
      api.curation.removeMentions(
        video.id,
        [channel.id],
        AbortSignal.timeout(WRITE_TIMEOUT_MS)
      ),
    onSuccess: (count, channel) => {
      if (!count) {
        setRefused((set) => new Set(set).add(channel.id))
        if (onRefused) onRefused(channel)
        else toast.info(t("videoEdit.mentions.notYours"))
        return
      }
      queryClient.setQueryData<ChannelSummary[]>(mentionsKey, (list) =>
        (list ?? mentions).filter((item) => item.id !== channel.id)
      )
      reconcileVideoEdits({ [video.id]: { removeMentions: [channel.id] } })
      toast(t("videoEdit.mentions.removed", { name: label(channel) }), {
        action: {
          label: t("videoEdit.undo"),
          onClick: () => add.mutate(channel),
        },
      })
    },
    onError: () => toast.error(t("videoEdit.mentions.removeFailed")),
  })

  return {
    canAdd,
    mentions,
    failed: query.isError,
    retry: () => void query.refetch(),
    busy: query.isPending || add.isPending || remove.isPending,
    label,
    isRemoving: (channel: ChannelSummary) =>
      remove.isPending && remove.variables.id === channel.id,
    /** Someone else added this one, so it isn't this person's to remove. */
    isLocked: (channel: ChannelSummary) =>
      refused.has(channel.id) && !can(user, "mention.remove-any"),
    add: (channel: ChannelSummary) => {
      setInput("")
      add.mutate(channel)
    },
    remove: (channel: ChannelSummary) => remove.mutate(channel),
    suggestions,
    input,
    setInput,
    results,
    noResults:
      typed.length < 2
        ? t("component.search.typeToSearch")
        : search.isFetching
          ? t("component.search.searching")
          : t("component.search.noMatch"),
  }
}
