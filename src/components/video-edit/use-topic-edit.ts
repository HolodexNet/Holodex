import { useMemo } from "react"
import { useMutation, useQuery } from "@tanstack/react-query"
import { toast } from "sonner"

import { api, ApiError } from "@/lib/api"
import { useChannel } from "@/lib/channel-queries"
import { reconcileVideoEdits } from "@/lib/curation-cache"
import { useT } from "@/lib/i18n"
import { can, canChangeTopic } from "@/lib/permissions"
import { queryClient } from "@/lib/queries"
import { planTopicEdit } from "@/lib/selection-actions/topics"
import type { Video } from "@/lib/types"
import { suggestTopics, topicLabel } from "@/lib/video-edit/suggestions"
import {
  AUTOMATIC,
  isTopic,
  NO_TOPIC,
  topicChoice,
} from "@/lib/video-edit/topic-choice"
import { useAuth } from "@/stores/auth"

class TopicNotPermitted extends Error {}

export type TopicEdit = ReturnType<typeof useTopicEdit>

/**
 * One video's topic, and everything needed to change it. Until `armed`, only a
 * missing topic is looked up, to tell whether it's missing on purpose.
 */
export function useTopicEdit(video: Video, armed = true) {
  const { t } = useT()
  const user = useAuth((state) => state.user)
  const curator = can(user, "topic.clear")
  const topicKey = ["video-topic", video.id]

  const current = useQuery({
    queryKey: topicKey,
    queryFn: ({ signal }) => api.curation.topic(video.id, signal),
    staleTime: 30_000,
    retry: false,
    enabled: armed || !video.topic_id,
  })
  const catalog = useQuery({
    queryKey: ["curation-topics"],
    queryFn: ({ signal }) => api.curation.topics(signal),
    staleTime: 120_000,
    retry: false,
    enabled: armed && !!user,
  })
  const channelTopics = useChannel(video.channel.id, armed && !!user).data
    ?.top_topics

  const topic = current.data ? current.data.topic_id : (video.topic_id ?? null)
  const choice = current.data ? topicChoice(current.data) : null
  const editable = !!current.data && canChangeTopic(user, current.data)

  const rules = useQuery({
    queryKey: ["video-topic-rules", video.id],
    queryFn: async ({ signal }) => {
      const { videos } = await api.editor.videoTopics([video.id], signal)
      return videos[0]?.rules_topic_id ?? null
    },
    staleTime: 5 * 60_000,
    retry: false,
    enabled: armed && curator && choice !== null && choice !== AUTOMATIC,
  })

  const options = useMemo(
    () =>
      [...(catalog.data ?? [])]
        .sort((a, b) => (b.count ?? 0) - (a.count ?? 0))
        .map((item) => item.id),
    [catalog.data]
  )
  const suggestions = useMemo(
    () =>
      suggestTopics(video, options, channelTopics ?? []).filter(
        (id) => id !== topic
      ),
    [video, options, channelTopics, topic]
  )

  const save = useMutation({
    mutationFn: async (next: string) => {
      const signal = AbortSignal.timeout(30_000)
      if (next === AUTOMATIC) {
        const { videos } = await api.editor.unsetVideoTopics([video.id], signal)
        if (!videos[0]) throw new Error("videoMissing")
        return { topic_id: videos[0].topic_id, topic_approver_id: null }
      }
      const topicId = next === NO_TOPIC ? null : next
      const result = (await api.curation.setTopics(
        planTopicEdit([video.id], topicId),
        signal
      )) as { skipped_video_ids?: string[] } | null
      if (result?.skipped_video_ids?.includes(video.id))
        throw new TopicNotPermitted()
      return { topic_id: topicId, topic_approver_id: user?.id ?? null }
    },
    onSuccess: (saved) => {
      queryClient.setQueryData(topicKey, saved)
      reconcileVideoEdits({ [video.id]: { topicId: saved.topic_id } })
    },
    onError: (error) => {
      // Someone else may have got there first, so show what is really there now.
      void queryClient.invalidateQueries({ queryKey: topicKey })
      toast.error(
        error instanceof TopicNotPermitted ||
          (error instanceof ApiError && error.status === 403)
          ? t("videoEdit.topic.locked")
          : t("curation.topics.errors.rejected")
      )
    },
  })

  const apply = (next: string) => {
    if (next === choice || save.isPending) return
    const undoable = choice !== null && (curator || isTopic(choice))
    save.mutate(next, {
      onSuccess: () => {
        toast.success(
          next === AUTOMATIC
            ? t("videoEdit.topic.setAuto")
            : next === NO_TOPIC
              ? t("videoEdit.topic.setNone")
              : t("curation.topics.resultTopic", { topic: topicLabel(next) }),
          undoable
            ? {
                action: {
                  label: t("videoEdit.undo"),
                  onClick: () => save.mutate(choice),
                },
              }
            : undefined
        )
      },
    })
  }

  return {
    user,
    curator,
    current,
    editable,
    topic,
    /** A topic id, `AUTOMATIC` or `NO_TOPIC`, and null until it's known. */
    choice,
    /** What the video gets if it's automatic, as far as that's known. */
    rulesTopic: choice === AUTOMATIC ? topic : (rules.data ?? null),
    options,
    suggestions,
    loadingOptions: catalog.isPending,
    saving: save.isPending,
    saved: save.isSuccess,
    apply,
  }
}
