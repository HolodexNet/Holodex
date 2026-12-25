import { create } from "zustand"

import type { Video } from "@/lib/types"

interface PlaylistRef {
  id: number
  name: string
}

export type PlaylistDialogRequest =
  | {
      type: "create"
      videos: readonly Video[]
      /** Suggested name; without one, the videos' shared channel is used. */
      name?: string
      onCreated?: () => void
    }
  | { type: "rename"; playlist: PlaylistRef }
  | { type: "delete"; playlist: PlaylistRef }

export const usePlaylistDialog = create<{
  request: PlaylistDialogRequest | null
  open: (request: PlaylistDialogRequest) => void
  close: () => void
}>((set) => ({
  request: null,
  open: (request) => set({ request }),
  close: () => set({ request: null }),
}))
