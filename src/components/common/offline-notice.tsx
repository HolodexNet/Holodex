import { useState } from "react"
import { Link } from "react-router"

import { ExternalLink, LINKS } from "@/components/common/external-link"
import {
  ArrowClockwiseIcon,
  CloudSlashIcon,
  LogoTwitterIcon,
  SquaresFourIcon,
} from "@/components/icons"
import { Button } from "@/components/ui/button"
import { Callout } from "@/components/ui/callout"
import { Spinner } from "@/components/ui/spinner"
import { useT } from "@/lib/i18n"
import { formatClock } from "@/lib/time"
import { checkBackend, useBackend } from "@/stores/backend"

/**
 * Explains an outage at the top of a main page, over whatever had loaded.
 * Pages without one get the toast instead; see `useOfflineToast`.
 */
export function OfflineNotice() {
  const { t, lang } = useT()
  const offline = useBackend((s) => s.offline)
  const checkedAt = useBackend((s) => s.checkedAt)
  const [checking, setChecking] = useState(false)
  if (!offline) return null

  const check = () => {
    setChecking(true)
    void checkBackend().finally(() => setChecking(false))
  }

  return (
    <Callout tone="warning" role="status" className="mb-6 p-4">
      <CloudSlashIcon />
      <div className="grid min-w-0 flex-1 gap-3">
        <div className="grid max-w-3xl gap-1 text-pretty">
          <h2 className="font-medium">{t("component.offline.title")}</h2>
          <p>{t("component.offline.description")}</p>
          <p>{t("component.offline.multiviewWorks")}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            nativeButton={false}
            // Whoever leaves from here has read all that the toast would say.
            onClick={() => useBackend.setState({ acknowledged: true })}
            render={<Link to="/multiview" />}
          >
            <SquaresFourIcon data-icon="inline-start" />
            {t("component.offline.openMultiview")}
          </Button>
          <Button
            variant="outline"
            size="sm"
            nativeButton={false}
            render={<ExternalLink href={LINKS.twitter} />}
          >
            <LogoTwitterIcon data-icon="inline-start" />
            {t("component.offline.updates")}
          </Button>
          <Button variant="ghost" size="sm" disabled={checking} onClick={check}>
            {checking ? (
              <Spinner data-icon="inline-start" />
            ) : (
              <ArrowClockwiseIcon data-icon="inline-start" />
            )}
            {t("component.offline.checkNow")}
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">
          {t("component.offline.lastChecked", {
            time: formatClock(checkedAt, lang),
          })}
        </p>
      </div>
    </Callout>
  )
}
