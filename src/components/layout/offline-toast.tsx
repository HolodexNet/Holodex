import { useEffect, type ReactNode } from "react"
import { Link, useLocation } from "react-router"
import { toast } from "sonner"

import {
  ExternalLink,
  LINKS,
  textLink,
} from "@/components/common/external-link"
import { useT } from "@/lib/i18n"
import { useBackend } from "@/stores/backend"

/** The pages with an OfflineNotice, which already says all of this. */
const HAS_NOTICE = /^\/(favorites|music\/liked|music\/browse\/[^/]+)?\/?$/

/** A component, so that a toast on screen follows the language. */
function Text({ id }: { id: "title" | "backOnline" }) {
  const { t } = useT()
  switch (id) {
    case "title":
      return t("component.offline.title")
    case "backOnline":
      return t("component.offline.backOnline")
  }
}

function MoreInfo() {
  const { t } = useT()
  const links: Record<string, ReactNode> = {
    "{home}": (
      <Link key="home" to="/" className={textLink}>
        {t("component.offline.mainPage")}
      </Link>
    ),
    "{twitter}": (
      <ExternalLink key="twitter" href={LINKS.twitter} className={textLink}>
        Twitter
      </ExternalLink>
    ),
  }
  return t("component.offline.moreInfo")
    .split(/(\{\w+\})/)
    .map((part) => links[part] ?? part)
}

/**
 * Tells viewers of any other page about an outage and leaves the page as it
 * is. Closing the toast settles the matter until the next outage.
 */
export function useOfflineToast() {
  const { pathname } = useLocation()
  const unaware = useBackend((s) => s.offline && !s.acknowledged)
  const show = unaware && !HAS_NOTICE.test(pathname)

  useEffect(() => {
    if (!show) return
    let withdrawn = false
    const id = toast.error(<Text id="title" />, {
      description: <MoreInfo />,
      duration: Infinity,
      closeButton: true,
      // Sonner calls this for toast.dismiss() too, not only for the viewer.
      onDismiss: () => {
        if (!withdrawn) useBackend.setState({ acknowledged: true })
      },
    })
    return () => {
      withdrawn = true
      toast.dismiss(id)
    }
  }, [show])

  useEffect(
    () =>
      useBackend.subscribe((state, previous) => {
        if (previous.offline && !state.offline)
          toast.success(<Text id="backOnline" />)
      }),
    []
  )
}
