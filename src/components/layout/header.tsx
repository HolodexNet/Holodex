import { lazy, Suspense, useState } from "react"
import { Link, useLocation } from "react-router"

import { Logo, LogoOutline } from "@/components/common/logo"
import {
  ArrowLeftIcon,
  ListIcon,
  MagnifyingGlassIcon,
  MusicNotesFillIcon,
  PlayIcon,
} from "@/components/icons"
import { Button } from "@/components/ui/button"
import { SEARCH_BAR_FRAME_CLASS } from "@/components/search/search-bar-styles"
import { useSidebar } from "@/components/ui/sidebar"
import { useT } from "@/lib/i18n"
import { isMusicLocation } from "@/lib/music-route"
import { useSettings } from "@/stores/settings"
import { SearchBar } from "./search-bar"
import { UserMenu } from "./user-menu"

const MusicSearchBar = lazy(() =>
  import("@/components/music/search-bar").then((module) => ({
    default: module.MusicSearchBar,
  }))
)

const HOME_PATHS = {
  home: "/",
  favorites: "/favorites",
  multiview: "/multiview",
} as const

const SELECTED = "text-brand hover:text-brand"

function SearchControl({
  music,
  autoFocus,
  onCommit,
}: {
  music: boolean
  autoFocus?: boolean
  onCommit?: () => void
}) {
  const { t } = useT()
  return (
    <div className="flex min-w-0 flex-1 items-center gap-2">
      <div
        role="group"
        aria-label={t("component.search.searchType")}
        className="flex h-9 shrink-0 gap-0.5 rounded-2xl border border-input bg-background/60 p-px"
      >
        <Button
          variant="ghost"
          className={music ? "text-muted-foreground" : SELECTED}
          size="icon-sm"
          nativeButton={false}
          render={
            <Link
              to="/search"
              aria-label={t("component.search.searchVideos")}
              title={t("component.search.searchVideos")}
              aria-current={!music || undefined}
              onClick={onCommit}
            />
          }
        >
          <PlayIcon />
        </Button>
        <span aria-hidden className="my-2 w-px bg-foreground/20" />
        <Button
          variant="ghost"
          className={music ? SELECTED : "text-muted-foreground"}
          size="icon-sm"
          nativeButton={false}
          render={
            <Link
              to="/music/search"
              aria-label={t("musicdex.sidebar.searchMusic")}
              title={t("musicdex.sidebar.searchMusic")}
              aria-current={music || undefined}
              onClick={onCommit}
            />
          }
        >
          <MusicNotesFillIcon />
        </Button>
      </div>
      {music ? (
        <Suspense
          fallback={<div aria-hidden className={SEARCH_BAR_FRAME_CLASS} />}
        >
          <MusicSearchBar autoFocus={autoFocus} onCommit={onCommit} />
        </Suspense>
      ) : (
        <SearchBar autoFocus={autoFocus} onCommit={onCommit} />
      )}
    </div>
  )
}

export function Header() {
  const { t } = useT()
  const { toggleSidebar } = useSidebar()
  const defaultOpen = useSettings((s) => s.defaultOpen)
  const [mobileSearch, setMobileSearch] = useState(false)
  const music = isMusicLocation(useLocation())

  return (
    <header className="sticky top-0 z-40 border-b bg-header pt-safe">
      {/* Decorative oversized outline mark bleeding off behind the brand. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        <LogoOutline className="absolute top-1/2 left-24 h-[260%] -translate-y-1/2 -rotate-12 opacity-25 blur-[0.5px] drop-shadow-[0_0_10px_var(--primary)] sm:left-40 dark:opacity-30" />
      </div>
      <div className="relative flex h-(--header-height) items-center gap-1 px-2 sm:gap-2 sm:px-3">
        {mobileSearch ? (
          <>
            <Button
              variant="ghost"
              size="icon"
              aria-label={t("views.app.close_btn")}
              onClick={() => setMobileSearch(false)}
            >
              <ArrowLeftIcon className="size-5" />
            </Button>
            <SearchControl
              music={music}
              autoFocus
              onCommit={() => setMobileSearch(false)}
            />
          </>
        ) : (
          <>
            <Button
              variant="ghost"
              size="icon"
              aria-label={t("component.mainNav.toggleSidebar")}
              onClick={toggleSidebar}
            >
              <ListIcon className="size-5" />
            </Button>

            <div className="flex min-w-0 items-center gap-2 sm:gap-3 md:max-w-[40%]">
              <Link
                to={HOME_PATHS[defaultOpen]}
                aria-label="holodex"
                className="flex shrink-0 items-center gap-2 rounded-lg p-1 focus-ring outline-none"
              >
                <Logo />
                <span className="hidden text-xl font-[750] tracking-tighter sm:inline">
                  holo<span className="text-brand">dex.</span>
                </span>
              </Link>
            </div>

            <div className="ml-auto hidden max-w-xl min-w-0 flex-1 md:block">
              <SearchControl music={music} />
            </div>

            <div className="ml-auto flex shrink-0 items-center md:ml-0">
              <Button
                variant="ghost"
                size="icon"
                className="md:hidden"
                aria-label={t("component.search.searchLabel")}
                onClick={() => setMobileSearch(true)}
              >
                <MagnifyingGlassIcon className="size-5" />
              </Button>
              <UserMenu />
            </div>
          </>
        )}
      </div>
    </header>
  )
}
