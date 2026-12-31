import type { CSSProperties } from "react"
import { matchPath, Outlet, useLocation } from "react-router"

import { MusicPlayerHost } from "@/components/music/player-host"
import { PlaylistDialogHost } from "@/components/playlist/playlist-dialog-host"
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar"
import { SelectionActionHost } from "@/components/selection/action-dialog-host"
import { SelectionTrayHost } from "@/components/selection/selection-tray-host"
import { QuickEditHost } from "@/components/video-edit/quick-edit"
import { ReportHost } from "@/components/video/report"
import { readSessionParams } from "@/lib/tlclient/session-params"
import { useUi } from "@/stores/ui"
import { useMusicPlayer } from "@/stores/music-player"
import { isIosBrowser, isIosStandalone, standalone } from "@/stores/pwa"
import { useSettings } from "@/stores/settings"
import { AppSidebar } from "./app-sidebar"
import { BottomNav } from "./bottom-nav"
import { BottomPattern } from "./bottom-pattern"
import { Header } from "./header"
import { PullToRefresh } from "./pull-to-refresh"

/** The header, sidebar and everything else around an ordinary page. */
export function AppShell() {
  const location = useLocation()
  const sidebarOpen = useUi((s) => s.sidebarOpen)
  const setSidebarOpen = useUi((s) => s.setSidebarOpen)
  const hasMusic = useMusicPlayer((s) => !!s.current)
  const smallHeader = useSettings((s) => s.headerSize === "small")

  if (
    matchPath("/tlclient", location.pathname) &&
    readSessionParams(new URLSearchParams(location.search)).main
  ) {
    return <Outlet />
  }

  return (
    <SidebarProvider
      open={sidebarOpen}
      data-standalone={standalone || undefined}
      data-ios-browser={isIosBrowser || undefined}
      data-ios-standalone={isIosStandalone || undefined}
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
        {/* Transparent so the pattern shows; the body has the same colour. */}
        <SidebarInset className="min-w-0 bg-transparent pb-[calc(var(--music-player-height,0px)+3.5rem+var(--safe-bottom))] md:pb-(--music-player-height,0px)">
          <BottomPattern className="fixed bottom-[calc(var(--music-player-height,0px)+3.5rem+var(--safe-bottom))] left-0 -z-10 md:bottom-(--music-player-height,0px)" />
          {standalone && <PullToRefresh key={location.key} />}
          <Outlet />
        </SidebarInset>
      </div>
      <BottomNav />
      <MusicPlayerHost />
      <SelectionTrayHost />
      <SelectionActionHost />
      <PlaylistDialogHost />
      <QuickEditHost />
      <ReportHost />
    </SidebarProvider>
  )
}
