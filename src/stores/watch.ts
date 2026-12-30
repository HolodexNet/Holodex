import { create } from "zustand"
import { persist } from "zustand/middleware"

import { DEFAULT_PANELS, TL_PANELS } from "@/lib/multiview/chat"
import type { ChatPanels } from "@/lib/multiview/types"
import { readLegacyState } from "./legacy"

/** Archives keep their own choice: without the extension they have no chat. */
export type ChatKind = "live" | "archive"

export interface ChatChoice {
  open: boolean
  panels: ChatPanels
}

interface WatchStore {
  theater: boolean
  live: ChatChoice
  archive: ChatChoice
  toggleTheater: () => void
  setChat: (kind: ChatKind, choice: Partial<ChatChoice>) => void
}

function initial(): Pick<WatchStore, "theater" | ChatKind> {
  const legacy = readLegacyState()?.watch
  const chat = legacy?.showLiveChat ?? true
  const tl = legacy?.showTL ?? false
  return {
    theater: legacy?.theaterMode ?? false,
    live: {
      open: chat || tl,
      panels: chat || tl ? { chat, tl } : DEFAULT_PANELS,
    },
    archive: { open: tl, panels: TL_PANELS },
  }
}

/** Not synced between tabs, or closing the chat in one would close it in all. */
export const useWatch = create<WatchStore>()(
  persist(
    (set) => ({
      ...initial(),
      toggleTheater: () => set((state) => ({ theater: !state.theater })),
      setChat: (kind, choice) =>
        set((state) => ({ [kind]: { ...state[kind], ...choice } })),
    }),
    { name: "holodex-v3/watch", version: 1 }
  )
)
