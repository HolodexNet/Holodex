import { useState } from "react"
import { toast } from "sonner"

import { TrashIcon } from "@/components/icons"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Spinner } from "@/components/ui/spinner"
import { useT } from "@/lib/i18n"
import { deletePlaceholder } from "@/lib/placeholder-queries"
import type { Video } from "@/lib/types"
import { videoTitle } from "@/lib/video"
import { useSettings } from "@/stores/settings"

/** A delete button that asks first. */
export function DeletePlaceholder({
  video,
  onDeleted,
  className,
}: {
  video: Video
  onDeleted: () => void
  className?: string
}) {
  const { t } = useT()
  const preferEnglish = useSettings((s) => s.useEnglishName)
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const name = videoTitle(video, preferEnglish)

  const confirm = async () => {
    setBusy(true)
    try {
      await deletePlaceholder(video)
      toast.success(t("playlists.deleted", { name }))
      setOpen(false)
      onDeleted()
    } catch {
      toast.error(t("placeholderForm.errors.deleteFailed"))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !busy && setOpen(next)}>
      <DialogTrigger
        render={<Button variant="destructive" className={className} />}
      >
        <TrashIcon data-icon="inline-start" />
        {t("views.library.deleteConfirmationOK")}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="pr-8 leading-snug wrap-anywhere">
            {t("playlists.deleteTitle", { name })}
          </DialogTitle>
          <DialogDescription>
            {t("placeholderForm.deleteHint")}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose render={<Button variant="outline" disabled={busy} />}>
            {t("views.library.deleteConfirmationCancel")}
          </DialogClose>
          <Button
            variant="destructive"
            disabled={busy}
            onClick={() => void confirm()}
          >
            {busy && <Spinner />}
            {t("views.library.deleteConfirmationOK")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
