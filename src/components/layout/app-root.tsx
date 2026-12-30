import { useEffect } from "react"
import { Outlet, ScrollRestoration, useLocation } from "react-router"
import { toast } from "sonner"

import { Toaster } from "@/components/ui/sonner"
import { TooltipProvider } from "@/components/ui/tooltip"
import { api } from "@/lib/api"
import { setLanguage, useT } from "@/lib/i18n"
import { isMusicLocation } from "@/lib/music-route"
import { ThemeSync } from "@/lib/theme/use-theme"
import { useAuth } from "@/stores/auth"
import { useMusicPlayer } from "@/stores/music-player"
import { useSettings } from "@/stores/settings"
import { useOfflineToast } from "./offline-toast"
import { PwaHost } from "./pwa-host"

/** Confirms a stored login is still valid and picks up role changes. */
function useSessionRefresh() {
  useEffect(() => {
    if (!useAuth.getState().jwt) return
    const controller = new AbortController()
    api
      .refreshSession(controller.signal)
      .then((session) => {
        if (session?.jwt && session.user) useAuth.getState().setSession(session)
      })
      // A rejected token already logged the user out; anything else (offline,
      // server down) should leave the session alone.
      .catch(() => {})
    return () => controller.abort()
  }, [])
}

/** Not a string, so it retranslates if the language loads after the toast. */
function MusicCollapsedMessage() {
  const { t } = useT()
  return t("views.settings.musicSidebarCollapsed")
}

function useMusicVisits() {
  const location = useLocation()
  const inMusic = isMusicLocation(location)
  useEffect(() => {
    if (useSettings.getState().trackMusicVisit(inMusic))
      toast.info(<MusicCollapsedMessage />, { duration: 15_000 })
  }, [inMusic, location.key])
}

/**
 * What every page shares, whether it sits in the app shell or takes over the
 * whole window: theme, language, the session and toasts.
 */
export function AppRoot() {
  const lang = useSettings((s) => s.lang)
  const hasMusic = useMusicPlayer((s) => !!s.current)

  useSessionRefresh()
  useMusicVisits()
  useOfflineToast()

  useEffect(
    () =>
      useAuth.subscribe((session, previous) => {
        if (previous.user && session.user?.id !== previous.user.id)
          useMusicPlayer.getState().close()
      }),
    []
  )

  useEffect(() => {
    void setLanguage(lang)
  }, [lang])

  return (
    <TooltipProvider delay={300}>
      <ThemeSync />
      <Outlet />
      <Toaster
        position="bottom-center"
        offset={{
          top: "calc(1.5rem + var(--safe-top))",
          bottom: `calc(${hasMusic ? "6.5rem" : "1.5rem"} + var(--safe-bottom))`,
          left: "calc(1.5rem + var(--safe-left))",
          right: "calc(1.5rem + var(--safe-right))",
        }}
        mobileOffset={{
          top: "calc(1rem + var(--safe-top))",
          bottom: `calc(${hasMusic ? "9rem" : "4.5rem"} + var(--safe-bottom))`,
          left: "calc(1rem + var(--safe-left))",
          right: "calc(1rem + var(--safe-right))",
        }}
      />
      <PwaHost />
      <ScrollRestoration />
    </TooltipProvider>
  )
}
