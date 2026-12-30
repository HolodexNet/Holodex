import { lazy, useState } from "react"

import { LazyDialogBody } from "@/components/common/lazy-dialog-body"
import { Dialog, DialogContent } from "@/components/ui/dialog"
import {
  usePlaylistDialog,
  type PlaylistDialogRequest,
} from "@/stores/playlist-dialog"

const PlaylistForm = lazy(() =>
  import("./playlist-forms").then((module) => ({
    default: module.PlaylistForm,
  }))
)

function PlaylistDialog({ request }: { request: PlaylistDialogRequest }) {
  const close = usePlaylistDialog((state) => state.close)
  const [busy, setBusy] = useState(false)
  return (
    <Dialog open onOpenChange={(open) => !open && !busy && close()}>
      <DialogContent>
        <LazyDialogBody className={request.type === "delete" ? "h-20" : "h-44"}>
          <PlaylistForm request={request} busy={busy} setBusy={setBusy} />
        </LazyDialogBody>
      </DialogContent>
    </Dialog>
  )
}

export function PlaylistDialogHost() {
  const request = usePlaylistDialog((state) => state.request)
  return request && <PlaylistDialog request={request} />
}
