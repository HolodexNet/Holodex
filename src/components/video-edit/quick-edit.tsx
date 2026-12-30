import { lazy } from "react"
import { create } from "zustand"

import { LazyDialogBody } from "@/components/common/lazy-dialog-body"
import { PencilSimpleIcon } from "@/components/icons"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { DropdownMenuItem } from "@/components/ui/dropdown-menu"
import { useT } from "@/lib/i18n"
import { can } from "@/lib/permissions"
import type { Video } from "@/lib/types"
import { channelName, videoTitle } from "@/lib/video"
import { useAuth } from "@/stores/auth"
import { useSettings } from "@/stores/settings"

/**
 * The editors' shortcut: fix a video's topic and participants right from its card,
 * without leaving the feed. Selecting the video and opening the editor gets to the
 * same place in a few more clicks, so this is a convenience and nothing depends on
 * it: this file, quick-edit-form.tsx, and one line each in the video menu, the watch
 * page and the app shell are all there is.
 */

const useQuickEdit = create<{
  video: Video | null
  open: (video: Video) => void
  close: () => void
}>((set) => ({
  video: null,
  open: (video) => set({ video }),
  close: () => set({ video: null }),
}))

const QuickEditForm = lazy(() =>
  import("./quick-edit-form").then((module) => ({
    default: module.QuickEditForm,
  }))
)

export const canQuickEdit = (user: Parameters<typeof can>[0]) =>
  can(user, "smart.edit")

export function QuickEditItem({ video }: { video: Video }) {
  const { t } = useT()
  const user = useAuth((state) => state.user)
  if (!canQuickEdit(user)) return null
  return (
    <DropdownMenuItem onClick={() => useQuickEdit.getState().open(video)}>
      <PencilSimpleIcon className="text-muted-foreground" />
      {t("videoEdit.quick.menu")}
    </DropdownMenuItem>
  )
}

/** For beside the topic and participants themselves. */
export function QuickEditButton({ video }: { video: Video }) {
  const { t } = useT()
  const user = useAuth((state) => state.user)
  if (!canQuickEdit(user)) return null
  return (
    <Button
      variant="ghost"
      size="icon-xs"
      className="text-muted-foreground"
      aria-label={t("videoEdit.quick.menu")}
      title={t("videoEdit.quick.menu")}
      onClick={() => useQuickEdit.getState().open(video)}
    >
      <PencilSimpleIcon />
    </Button>
  )
}

export function QuickEditHost() {
  const preferEnglish = useSettings((state) => state.useEnglishName)
  const video = useQuickEdit((state) => state.video)
  const close = useQuickEdit((state) => state.close)
  if (!video) return null
  return (
    <Dialog open onOpenChange={(open) => !open && close()}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] grid-cols-[minmax(0,1fr)] gap-3 overflow-x-hidden overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="truncate pr-8">
            {videoTitle(video, preferEnglish)}
          </DialogTitle>
          <DialogDescription>
            {channelName(video.channel, preferEnglish)}
          </DialogDescription>
        </DialogHeader>
        <LazyDialogBody>
          <QuickEditForm key={video.id} video={video} onClose={close} />
        </LazyDialogBody>
      </DialogContent>
    </Dialog>
  )
}
