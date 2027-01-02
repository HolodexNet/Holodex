import { useEffect } from "react"
import { useLocation } from "react-router"
import { toast } from "sonner"

import { ExportIcon } from "@/components/icons"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { useT } from "@/lib/i18n"
import { applyUpdate } from "@/lib/service-worker"
import { useBackend } from "@/stores/backend"
import { useCanInstall, usePwa } from "@/stores/pwa"

/** A component, so that a toast on screen follows the language. */
function Text({
  id,
}: {
  id:
    | "views.app.update_available"
    | "views.app.update_btn"
    | "component.installPrompt.title"
    | "component.installPrompt.callToAction"
    | "component.installPrompt.notNowBtn"
    | "component.installPrompt.installBtn"
}) {
  const { t } = useT()
  return t(id)
}

function UpdateMessage() {
  const { t, lang } = useT()
  const message = usePwa((s) => s.updateMessage)
  return message?.[lang] || message?.en || t("views.app.update_minor")
}

function useUpdateToast() {
  const ready = usePwa((s) => s.updateReady)
  useEffect(() => {
    if (!ready) return
    const id = toast(<Text id="views.app.update_available" />, {
      description: <UpdateMessage />,
      duration: Infinity,
      closeButton: true,
      action: {
        label: <Text id="views.app.update_btn" />,
        onClick: applyUpdate,
      },
    })
    return () => {
      toast.dismiss(id)
    }
  }, [ready])
}

/** Days before the first suggestion, so that newcomers can look around. */
const FIRST_SUGGESTION = 2
const NEXT_SUGGESTION = 60

/** Suggests installing, on the home pages only, to viewers who came back. */
function useInstallSuggestion() {
  const { pathname } = useLocation()
  const canInstall = useCanInstall()
  const offline = useBackend((s) => s.offline)
  const show =
    canInstall && !offline && (pathname === "/" || pathname === "/favorites")

  useEffect(() => {
    if (!show) return
    const { suggestAfter, snoozeSuggestion, install } = usePwa.getState()
    if (!suggestAfter) snoozeSuggestion(FIRST_SUGGESTION)
    if (!suggestAfter || Date.now() < suggestAfter) return

    let withdrawn = false
    const snooze = () => {
      if (!withdrawn) snoozeSuggestion(NEXT_SUGGESTION)
    }
    const id = toast(<Text id="component.installPrompt.title" />, {
      description: <Text id="component.installPrompt.callToAction" />,
      duration: Infinity,
      action: {
        label: <Text id="component.installPrompt.installBtn" />,
        onClick: () => {
          snooze()
          install()
        },
      },
      cancel: {
        label: <Text id="component.installPrompt.notNowBtn" />,
        onClick: snooze,
      },
      onDismiss: snooze,
    })
    return () => {
      withdrawn = true
      toast.dismiss(id)
    }
  }, [show])
}

function IosInstallGuide() {
  const { t } = useT()
  const open = usePwa((s) => s.iosGuideOpen)
  return (
    <Dialog
      open={open}
      onOpenChange={(iosGuideOpen) => usePwa.setState({ iosGuideOpen })}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("component.installPrompt.iOS.popup")}</DialogTitle>
          <DialogDescription>
            {t("component.installPrompt.iOS.beforeExportIcon")}{" "}
            <ExportIcon className="inline size-5 align-text-bottom text-foreground" />{" "}
            {t("component.installPrompt.iOS.afterExportIcon")}
          </DialogDescription>
        </DialogHeader>
      </DialogContent>
    </Dialog>
  )
}

/** Everything the installable app says for itself: updates and installing. */
export function PwaHost() {
  useUpdateToast()
  useInstallSuggestion()
  return <IosInstallGuide />
}
