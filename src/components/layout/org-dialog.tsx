import { lazy } from "react"

import { LazyDialogBody } from "@/components/common/lazy-dialog-body"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { useT } from "@/lib/i18n"
import type { Org } from "@/lib/types"

const OrgList = lazy(() =>
  import("./org-list").then((module) => ({ default: module.OrgList }))
)

/** Picks an organization when given `onSelect`, else ticks sidebar ones. */
export function OrgDialog({
  open,
  onOpenChange,
  onSelect,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSelect?: (org: Org) => void
}) {
  const { t } = useT()
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[min(44rem,calc(100svh-2rem))] flex-col gap-4 p-4 sm:max-w-lg sm:p-5">
        <DialogHeader className="px-1">
          <DialogTitle>{t("views.channels.sortOptions.org")}</DialogTitle>
          {!onSelect && (
            <DialogDescription>
              {t("component.orgSelector.hint")}
            </DialogDescription>
          )}
        </DialogHeader>
        <LazyDialogBody className="h-176 min-h-40">
          <OrgList
            onSelect={
              onSelect &&
              ((org) => {
                onSelect(org)
                onOpenChange(false)
              })
            }
          />
        </LazyDialogBody>
      </DialogContent>
    </Dialog>
  )
}
