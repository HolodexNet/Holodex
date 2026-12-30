import { Link, useLocation } from "react-router"

import { StateMessage } from "@/components/common/state-message"
import {
  ArrowSquareOutIcon,
  HouseLineIcon,
  WarningIcon,
} from "@/components/icons"
import { Button } from "@/components/ui/button"
import { useDocumentTitle } from "@/hooks/use-document-title"
import { useT } from "@/lib/i18n"

/**
 * Stand-in for routes the rewrite has not reached yet (script editor, relay bot, ...).
 * It keeps links working by pointing at the same path on the current production
 * site instead of dead-ending.
 */
export function NotReadyPage() {
  const { t } = useT()
  const location = useLocation()
  const legacyUrl = `https://holodex.net${location.pathname}${location.search}${location.hash}`

  return (
    <StateMessage
      icon={<WarningIcon />}
      title={t("views.notReady.title")}
      description={t("views.notReady.description")}
    >
      <Button
        nativeButton={false}
        render={
          <a href={legacyUrl} target="_blank" rel="noopener noreferrer" />
        }
      >
        <ArrowSquareOutIcon data-icon="inline-start" />
        {t("views.notReady.openLegacy")}
      </Button>
    </StateMessage>
  )
}

export function NotFoundPage() {
  const { t } = useT()
  useDocumentTitle(t("views.notFound.title"))

  return (
    <StateMessage icon={<WarningIcon />} title={t("views.notFound.title")}>
      <Button nativeButton={false} render={<Link to="/" />}>
        <HouseLineIcon data-icon="inline-start" />
        {t("views.notFound.back")}
      </Button>
    </StateMessage>
  )
}
