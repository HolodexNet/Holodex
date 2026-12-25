import { lazy, Suspense } from "react"

import { usePlaylistDialog } from "@/stores/playlist-dialog"

const PlaylistDialogs = lazy(() =>
  import("./playlist-dialogs").then((module) => ({
    default: module.PlaylistDialogs,
  }))
)

export function PlaylistDialogHost() {
  const request = usePlaylistDialog((state) => state.request)
  if (!request) return null
  return (
    <Suspense fallback={null}>
      <PlaylistDialogs request={request} />
    </Suspense>
  )
}
