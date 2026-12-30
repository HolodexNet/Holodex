import { lazy } from "react"
import { useLocation } from "react-router"
import { create } from "zustand"

import { LazyDialogBody } from "@/components/common/lazy-dialog-body"
import { FlagIcon } from "@/components/icons"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { DropdownMenuItem } from "@/components/ui/dropdown-menu"
import { ALL_VTUBERS } from "@/lib/consts"
import { useT } from "@/lib/i18n"
import type { Video } from "@/lib/types"
import { channelName, videoTitle } from "@/lib/video"
import { useOrgStore } from "@/stores/org"
import { useSettings } from "@/stores/settings"

/**
 * Reporting a video to the moderators. Open to everyone, signed in or not; the
 * form loads on demand and its dialog lives once in the app shell.
 */

interface ReportTarget {
  video: Video
  /** The org whose feed the video turned up in, when it isn't the channel's own. */
  org: string | null
}

const useReport = create<{
  target: ReportTarget | null
  open: (target: ReportTarget) => void
  close: () => void
}>((set) => ({
  target: null,
  open: (target) => set({ target }),
  close: () => set({ target: null }),
}))

const ReportForm = lazy(() =>
  import("./report-form").then((module) => ({ default: module.ReportForm }))
)

export function ReportItem({ video }: { video: Video }) {
  const { t } = useT()
  const { pathname } = useLocation()
  const orgName = useOrgStore((state) => state.currentOrg.name)
  // Only the org feed on Home mixes in other orgs' videos (as collabs).
  const org =
    pathname === "/" && orgName !== ALL_VTUBERS && video.channel.org !== orgName
      ? orgName
      : null
  return (
    <DropdownMenuItem onClick={() => useReport.getState().open({ video, org })}>
      <FlagIcon className="text-muted-foreground" />
      {t("component.reportDialog.title")}
    </DropdownMenuItem>
  )
}

export function ReportHost() {
  const { t } = useT()
  const preferEnglish = useSettings((state) => state.useEnglishName)
  const target = useReport((state) => state.target)
  const close = useReport((state) => state.close)
  if (!target) return null
  const { video, org } = target
  return (
    <Dialog open onOpenChange={(open) => !open && close()}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] grid-cols-[minmax(0,1fr)] gap-4 overflow-x-hidden overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t("component.reportDialog.title")}</DialogTitle>
          <DialogDescription className="grid gap-0.5">
            <span className="line-clamp-2 font-medium text-foreground">
              {videoTitle(video, preferEnglish)}
            </span>
            <span>{channelName(video.channel, preferEnglish)}</span>
          </DialogDescription>
        </DialogHeader>
        <LazyDialogBody className="h-96">
          <ReportForm key={video.id} video={video} org={org} onClose={close} />
        </LazyDialogBody>
      </DialogContent>
    </Dialog>
  )
}
