import { lazy, useState } from "react"

import { LazyDialogBody } from "@/components/common/lazy-dialog-body"
import { Dialog, DialogContent } from "@/components/ui/dialog"
import {
  useSelectionAction,
  type SelectionActionRequest,
} from "@/stores/selection-action"

const MentionActionForm = lazy(() =>
  import("./mention-action-form").then((module) => ({
    default: module.MentionActionForm,
  }))
)

const SmartActionForm = lazy(() =>
  import("./smart-action-form").then((module) => ({
    default: module.SmartActionForm,
  }))
)

const TopicActionForm = lazy(() =>
  import("./topic-action-form").then((module) => ({
    default: module.TopicActionForm,
  }))
)

type Busy = "prepare" | "run" | "check" | null

export interface ActionFormProps {
  request: SelectionActionRequest
  busy: Busy
  setBusy: (busy: Busy) => void
}

function SelectionActionDialog({
  request,
}: {
  request: SelectionActionRequest
}) {
  const close = useSelectionAction((state) => state.close)
  const [busy, setBusy] = useState<Busy>(null)
  const locked = request.action === "set-topic" ? !!busy : busy === "run"
  const props = { request, busy, setBusy }
  return (
    <Dialog open onOpenChange={(open) => !open && !locked && close()}>
      <DialogContent
        showCloseButton={!locked}
        className="max-h-[calc(100dvh-2rem)] gap-4 overflow-y-auto sm:max-w-xl"
      >
        <LazyDialogBody className="h-52">
          {request.action === "add-mentions" ? (
            <MentionActionForm {...props} />
          ) : request.action === "set-topic" ? (
            <TopicActionForm {...props} />
          ) : (
            <SmartActionForm {...props} action={request.action} />
          )}
        </LazyDialogBody>
      </DialogContent>
    </Dialog>
  )
}

export function SelectionActionHost() {
  const request = useSelectionAction((state) => state.request)
  return request && <SelectionActionDialog key={request.id} request={request} />
}
