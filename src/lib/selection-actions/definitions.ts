/**
 * What can be done to a selection of videos, and to which. Menus need this right
 * away; carrying the actions out is in the files next to this one.
 */
import type { Video } from "../types"

export const MENTION_VIDEO_LIMIT = 50
export const TOPIC_VIDEO_LIMIT = 2000

export const SMART_ACTIONS = [
  {
    id: "merge-participants",
    label: "curation.smart.merge-participants",
    minimum: 2,
    maximum: 12,
  },
  {
    id: "make-simulcast",
    label: "curation.smart.make-simulcast",
    minimum: 2,
    maximum: 12,
  },
  {
    id: "make-refer",
    label: "curation.smart.make-refer",
    minimum: 2,
    maximum: 4,
  },
  {
    id: "dissociate-video",
    label: "curation.smart.dissociate-video",
    minimum: 1,
    maximum: 20,
    destructive: true,
  },
  {
    id: "dissociate-channel",
    label: "curation.smart.dissociate-channel",
    minimum: 1,
    maximum: 50,
    destructive: true,
  },
  {
    id: "remove-mentions",
    label: "curation.smart.remove-mentions",
    minimum: 1,
    maximum: 50,
    destructive: true,
  },
] as const

export type SmartActionId = (typeof SMART_ACTIONS)[number]["id"]

export interface SmartPageContext {
  pageVideoId?: string
  pageChannelId?: string
}

export function smartPageContext(path: string): SmartPageContext {
  const match = /^\/(watch|channel)\/([^/]+)/.exec(path)
  if (!match) return {}
  try {
    return match[1] === "watch"
      ? { pageVideoId: decodeURIComponent(match[2]) }
      : { pageChannelId: decodeURIComponent(match[2]) }
  } catch {
    return {}
  }
}

export function smartActionIssue(
  action: SmartActionId,
  videos: readonly Video[]
): string | null {
  const definition = SMART_ACTIONS.find((entry) => entry.id === action)!
  const unique = [...new Map(videos.map((video) => [video.id, video])).values()]
  if (unique.length < definition.minimum) return "tooFew"
  if (unique.length > definition.maximum) return "tooMany"
  if (
    action === "make-simulcast" &&
    unique.some((video) => video.type !== "stream")
  )
    return "streamsOnly"
  if (
    (action === "make-refer" || action === "merge-participants") &&
    unique.some(
      (video) =>
        video.type === "placeholder" || video.type === "legacy-placeholder"
    )
  )
    return "noPlaceholders"
  return null
}

export function isMentionSmartAction(action: SmartActionId): boolean {
  return (
    action === "merge-participants" ||
    action === "dissociate-channel" ||
    action === "remove-mentions"
  )
}
