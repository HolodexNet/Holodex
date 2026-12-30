import { lazy, Suspense, type CSSProperties } from "react"
import { matchPath, Outlet, useLocation } from "react-router"

import { PlaylistDialogHost } from "@/components/playlist/playlist-dialog-host"
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar"
import { SelectionActionHost } from "@/components/selection/action-dialog-host"
import { QuickEditHost } from "@/components/video-edit/quick-edit"
import { ReportHost } from "@/components/video/report"
import { useLatched } from "@/hooks/use-latched"
import { readSessionParams } from "@/lib/tlclient/session-params"
import { useUi } from "@/stores/ui"
import { useMusicPlayer } from "@/stores/music-player"
import { useSelection } from "@/stores/selection"
import { useSettings } from "@/stores/settings"
import { AppSidebar } from "./app-sidebar"
import { BottomNav } from "./bottom-nav"
import { Header } from "./header"

const MusicPlayer = lazy(() =>
  import("@/components/music/player").then((module) => ({
    default: module.MusicPlayer,
  }))
)
const SelectionTray = lazy(() =>
  import("@/components/selection/selection-tray").then((module) => ({
    default: module.SelectionTray,
  }))
)

/** The header, sidebar and everything else around an ordinary page. */
export function AppShell() {
  const location = useLocation()
  const sidebarOpen = useUi((s) => s.sidebarOpen)
  const setSidebarOpen = useUi((s) => s.setSidebarOpen)
  const hasMusic = useMusicPlayer((s) => !!s.current)
  const smallHeader = useSettings((s) => s.headerSize === "small")
  const playerLoaded = useLatched(hasMusic)
  const selecting = useSelection((s) => s.selecting)

  if (
    matchPath("/tlclient", location.pathname) &&
    readSessionParams(new URLSearchParams(location.search)).main
  ) {
    return <Outlet />
  }

  return (
    <SidebarProvider
      open={sidebarOpen}
      data-music-playing={hasMusic || undefined}
      data-small-header={smallHeader || undefined}
      onOpenChange={setSidebarOpen}
      className="flex-col"
      style={
        {
          "--sidebar-width": "15rem",
          "--sidebar-width-icon": "3rem",
        } as CSSProperties
      }
    >
      <Header />
      <div className="flex flex-1">
        <AppSidebar />
        <SidebarInset className="min-w-0 pb-[calc(var(--music-player-height,0px)+3.5rem+env(safe-area-inset-bottom,0px))] md:pb-(--music-player-height,0px)">
          <Outlet />
        </SidebarInset>
      </div>
      <BottomNav />
      {playerLoaded && (
        <Suspense fallback={null}>
          <MusicPlayer />
        </Suspense>
      )}
      {selecting && (
        <Suspense fallback={null}>
          <SelectionTray />
        </Suspense>
      )}
      <SelectionActionHost />
      <PlaylistDialogHost />
      <QuickEditHost />
      <ReportHost />
    </SidebarProvider>
  )
}
