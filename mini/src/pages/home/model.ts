import type { Group, LiveChannel, LiveVideo } from "../../../shared/live.ts"
import { formatDay } from "../../lib/format.ts"

export type Branch = "all" | "jp" | "en" | "id" | "devis" | "stars"

/** `official` channels belong to no branch, so only "all" shows them. */
export const BRANCHES: { id: Branch; label: string; groups: Group[] | null }[] =
  [
    { id: "all", label: "All", groups: null },
    { id: "jp", label: "JP", groups: ["jp"] },
    { id: "en", label: "EN", groups: ["en"] },
    { id: "id", label: "ID", groups: ["id"] },
    { id: "devis", label: "DEV_IS", groups: ["devis"] },
    { id: "stars", label: "HOLOSTARS", groups: ["stars", "stars_en"] },
  ]

type Channels = Record<string, LiveChannel>

function inBranch(video: LiveVideo, channels: Channels, branch: Branch) {
  const groups = BRANCHES.find((b) => b.id === branch)?.groups
  if (!groups) return true
  const group = channels[video.channelId]?.group
  return !!group && groups.includes(group)
}

export function filterByBranch(
  videos: LiveVideo[],
  channels: Channels,
  branch: Branch
): LiveVideo[] {
  return branch === "all"
    ? videos
    : videos.filter((video) => inBranch(video, channels, branch))
}

export function countByBranch(
  videos: LiveVideo[],
  channels: Channels
): Record<Branch, number> {
  const counts = { all: videos.length, jp: 0, en: 0, id: 0, devis: 0, stars: 0 }
  for (const branch of BRANCHES) {
    if (branch.id !== "all") {
      counts[branch.id] = filterByBranch(videos, channels, branch.id).length
    }
  }
  return counts
}

export interface DayGroup {
  label: string
  videos: LiveVideo[]
}

/** Consecutive runs by calendar day: the file is already sorted by start time. */
export function groupByDay(videos: LiveVideo[], now: number): DayGroup[] {
  const groups: DayGroup[] = []
  for (const video of videos) {
    const label = video.scheduledAt
      ? formatDay(video.scheduledAt, now)
      : "Time not set"
    const last = groups[groups.length - 1]
    if (last?.label === label) last.videos.push(video)
    else groups.push({ label, videos: [video] })
  }
  return groups
}
