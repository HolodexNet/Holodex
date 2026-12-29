import { create } from "zustand"
import { persist } from "zustand/middleware"

import type { ChannelSummary } from "@/lib/types"
import { syncAcrossTabs } from "./sync"

const CAPACITY = 8

interface RecentVtubersStore {
  /** Latest first. */
  recent: ChannelSummary[]
  remember: (channel: ChannelSummary) => void
}

// No photo: its address changes, and avatars can be found by id.
const slim = ({
  id,
  name,
  english_name,
  org,
}: ChannelSummary): ChannelSummary => ({
  id,
  name,
  english_name,
  org,
  type: "vtuber",
})

/** VTubers last visited here, or picked for a placeholder. */
export const useRecentVtubers = create<RecentVtubersStore>()(
  persist(
    (set) => ({
      recent: [],
      remember: (channel) =>
        set(({ recent }) => ({
          recent: [
            slim(channel),
            ...recent.filter((c) => c.id !== channel.id),
          ].slice(0, CAPACITY),
        })),
    }),
    { name: "holodex-v3/recent-vtubers", version: 1 }
  )
)

syncAcrossTabs(useRecentVtubers)
