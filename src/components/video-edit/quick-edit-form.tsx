import { Link } from "react-router"

import { Button } from "@/components/ui/button"
import { DialogFooter } from "@/components/ui/dialog"
import { useT } from "@/lib/i18n"
import type { Video } from "@/lib/types"
import { editableParts, editPath } from "@/lib/video-edit/routes"
import { MentionEditor } from "./mention-editor"
import { TopicEditor } from "./topic-editor"

/** Changes apply as they're made, so there's nothing to confirm on the way out. */
export function QuickEditForm({
  video,
  onClose,
}: {
  video: Video
  onClose: () => void
}) {
  const { t } = useT()
  const parts = editableParts(video)
  return (
    <>
      {parts.topic && <TopicEditor video={video} />}
      {parts.mentions && <MentionEditor video={video} />}
      <DialogFooter>
        <Button
          nativeButton={false}
          variant="ghost"
          render={<Link to={editPath(video.id)} onClick={onClose} />}
        >
          {t("videoEdit.quick.openEditor")}
        </Button>
        <Button onClick={onClose}>{t("curation.done")}</Button>
      </DialogFooter>
    </>
  )
}
