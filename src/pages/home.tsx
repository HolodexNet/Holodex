import { lazy, Suspense, useEffect, useId, useMemo, useState } from "react"
import { Link, useLocation } from "react-router"

import { LoadMore } from "@/components/common/load-more"
import { LogoOutline } from "@/components/common/logo"
import { OfflineNotice } from "@/components/common/offline-notice"
import { ErrorMessage, StateMessage } from "@/components/common/state-message"
import { SwitchRow } from "@/components/common/switch-row"
import {
  HeartIcon,
  CalendarBlankIcon,
  CalendarPlusIcon,
  CaretDownIcon,
  SlidersHorizontalIcon,
  TelevisionSimpleIcon,
  UsersFourIcon,
} from "@/components/icons"
import {
  HomeTabsLayout,
  MusicSearchLink,
  TAB_BY_HASH,
  type HomeTab,
} from "@/components/layout/home-tabs-layout"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { Separator } from "@/components/ui/separator"
import { Spinner } from "@/components/ui/spinner"
import { VideoList, VideoListSkeleton } from "@/components/video/video-list"
import { ViewMenu } from "@/components/video/view-menu"
import { useDocumentTitle } from "@/hooks/use-document-title"
import { ALL_VTUBERS } from "@/lib/consts"
import { useT } from "@/lib/i18n"
import { isMusicTabHash } from "@/lib/music-route"
import { can } from "@/lib/permissions"
import {
  flattenPages,
  useFavorites,
  useFavoritesLive,
  useOrgLive,
  useVideoFeed,
} from "@/lib/queries"
import type { Video } from "@/lib/types"
import { createVideoFilter } from "@/lib/video"
import { useAuth } from "@/stores/auth"
import { useBackend } from "@/stores/backend"
import { useHomePath } from "@/stores/home-path"
import { useOrgStore } from "@/stores/org"
import { useSettings } from "@/stores/settings"

type LiveSort = "latest" | "viewers"

const FeedFilters = lazy(() =>
  import("@/components/common/feed-filters").then((module) => ({
    default: module.FeedFilters,
  }))
)
const MusicHomeTab = lazy(() =>
  import("@/pages/music/home").then((module) => ({
    default: module.MusicHomeTab,
  }))
)
const MusicFavoritesTab = lazy(() =>
  import("@/pages/music/home").then((module) => ({
    default: module.MusicFavoritesTab,
  }))
)
const MusicRadiosTab = lazy(() =>
  import("@/pages/music/home").then((module) => ({
    default: module.MusicRadiosTab,
  }))
)
const MusicLibraryTab = lazy(() =>
  import("@/pages/music/library").then((module) => ({
    default: module.MusicLibraryTab,
  }))
)

function LiveSortControl({
  value,
  onChange,
}: {
  value: LiveSort
  onChange: (sort: LiveSort) => void
}) {
  const { t } = useT()
  const labelId = useId()
  const valueId = useId()
  const labels: Record<LiveSort, string> = {
    latest: t("views.home.sortStartTime"),
    viewers: t("views.home.sortViewers"),
  }
  return (
    <div className="flex items-center justify-between gap-2">
      <span id={labelId} className="shrink-0 text-xs text-muted-foreground">
        {t("views.search.sortByLabel")}
      </span>
      {/* Not a Select: menus are already part of the first load. */}
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-labelledby={`${labelId} ${valueId}`}
          render={
            <Button variant="ghost" size="sm" className="text-xs font-normal" />
          }
        >
          <span id={valueId}>{labels[value]}</span>
          <CaretDownIcon className="text-muted-foreground" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-auto min-w-36">
          <DropdownMenuRadioGroup
            value={value}
            onValueChange={(next: LiveSort) => onChange(next)}
          >
            {(["latest", "viewers"] as const).map((sort) => (
              <DropdownMenuRadioItem key={sort} value={sort} closeOnClick>
                {labels[sort]}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}

function FilterPopover({
  tab,
  favorites,
  liveSort,
  onLiveSort,
  before,
  onBefore,
}: {
  tab: HomeTab
  favorites: boolean
  liveSort: LiveSort
  onLiveSort: (sort: LiveSort) => void
  before: string
  onBefore: (date: string) => void
}) {
  const { t } = useT()
  const dateId = useId()
  const collateCollabs = useSettings((s) => s.collateCollabs)
  const set = useSettings((s) => s.set)
  const ignoredCount = useSettings((s) => s.ignoredTopics.length)

  return (
    <Popover>
      <PopoverTrigger
        render={
          <Button
            variant="ghost"
            size="icon"
            className="relative"
            aria-label={t("views.home.filters")}
          />
        }
      >
        <SlidersHorizontalIcon />
        {ignoredCount > 0 && (
          <span className="absolute top-1.5 right-1.5 size-2 rounded-full bg-primary ring-2 ring-background" />
        )}
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="max-h-(--available-height) w-[min(22rem,calc(100vw-1.5rem))] gap-3 overflow-y-auto overscroll-contain max-sm:**:data-[slot=hint]:hidden"
      >
        {tab === "live" ? (
          <div className="xl:hidden">
            <LiveSortControl value={liveSort} onChange={onLiveSort} />
            <SwitchRow
              label={t("views.home.collateCollabs")}
              description={t("views.home.collateCollabsHint")}
              checked={collateCollabs}
              onChange={(value) => set("collateCollabs", value)}
            />
            <Separator className="mt-2" />
          </div>
        ) : (
          <div className="flex items-center justify-between gap-3">
            <label htmlFor={dateId} className="text-sm font-medium">
              {t("views.home.uploadedBefore")}
            </label>
            <Input
              id={dateId}
              type="date"
              value={before}
              max={new Date().toISOString().slice(0, 10)}
              onChange={(event) => onBefore(event.target.value)}
              className="w-auto"
            />
          </div>
        )}
        {tab !== "live" && <Separator />}
        <Suspense
          fallback={
            <div className="flex h-96 items-center justify-center">
              <Spinner />
            </div>
          }
        >
          <FeedFilters favorites={favorites} />
        </Suspense>
      </PopoverContent>
    </Popover>
  )
}

/** The line between what is on air and what is scheduled. */
function ScheduleDivider() {
  const { t } = useT()
  const canCreate = useAuth((s) => can(s.user, "placeholder.write"))
  return (
    // Even sides keep the logo centered, whatever is on the right.
    <div className="my-4 grid grid-cols-[1fr_auto_1fr] items-center gap-4">
      <div role="separator" className="h-px bg-border" />
      <LogoOutline
        className="size-5 opacity-30 [&_path]:stroke-muted-foreground"
        strokeWidth={2.4}
      />
      <div className="flex items-center gap-2">
        <div className="h-px flex-1 bg-border" />
        {canCreate && (
          <Button
            variant="ghost"
            size="sm"
            nativeButton={false}
            className="-my-1.5 hidden text-xs text-muted-foreground md:inline-flex"
            render={<Link to="/add_placeholder" />}
          >
            <CalendarPlusIcon data-icon="inline-start" />
            {t("placeholderForm.create")}
          </Button>
        )}
      </div>
    </div>
  )
}

/** Same-time ties put real streams ahead of placeholders. */
function sortUpcoming(videos: Video[]): Video[] {
  return [...videos].sort((a, b) => {
    if (a.available_at !== b.available_at) return 0
    return Number(a.type === "placeholder") - Number(b.type === "placeholder")
  })
}

export function HomePage({ favorites = false }: { favorites?: boolean }) {
  const { t } = useT()
  const location = useLocation()

  const tab = TAB_BY_HASH[location.hash] ?? "live"
  const musicTab = isMusicTabHash(location.hash)
  const [liveSort, setLiveSort] = useState<LiveSort>("latest")
  const [before, setBefore] = useState("")
  const upcomingHeadingId = useId()

  useEffect(() => {
    useHomePath.setState({ homePath: favorites ? "/favorites" : "/" })
  }, [favorites])

  const offline = useBackend((s) => s.offline)
  const loggedIn = useAuth((s) => !!s.jwt)
  const orgName = useOrgStore((s) => s.currentOrg.name)
  const settings = useSettings()
  const { homeViewMode: mode, gridSize, scrollMode } = settings

  const { favorites: favoriteChannels, isPending: favoritesPending } =
    useFavorites()
  const hasFavorites = favoriteChannels.length > 0
  // The favorites feed is unfiltered when the list is empty, so never ask.
  const feedEnabled = !favorites || (loggedIn && hasFavorites)

  useDocumentTitle(
    tab === "radio"
      ? "Music Radios"
      : tab === "playlists"
        ? "Musicdex Playlists"
        : favorites
          ? t("component.mainNav.favorites")
          : null
  )

  const orgLive = useOrgLive(orgName, !favorites && !musicTab)
  const favoritesLive = useFavoritesLive(favorites && hasFavorites && !musicTab)
  const live = favorites ? favoritesLive : orgLive

  const {
    blockedChannels,
    ignoredTopics,
    hiddenGroups,
    hidePlaceholder,
    hideMissing,
    hide247,
    hideCollabStreams,
  } = settings
  const filter = useMemo(
    () =>
      createVideoFilter({
        settings: {
          blockedChannels,
          ignoredTopics,
          hiddenGroups,
          hidePlaceholder,
          hideMissing,
          hide247,
        },
        favoriteIds: new Set(favoriteChannels.map((f) => f.id)),
        org: favorites ? null : orgName,
        // Clips are always about someone else; the collab filter is for streams.
        hideCollabs:
          tab !== "clips" &&
          hideCollabStreams &&
          (favorites || orgName !== ALL_VTUBERS),
      }),
    [
      blockedChannels,
      ignoredTopics,
      hiddenGroups,
      hidePlaceholder,
      hideMissing,
      hide247,
      hideCollabStreams,
      favoriteChannels,
      favorites,
      orgName,
      tab,
    ]
  )

  const liveVideos = useMemo(() => {
    const visible = (live.data ?? []).filter(filter)
    const sorted =
      liveSort === "viewers"
        ? [...visible].sort(
            (a, b) => (b.live_viewers ?? 0) - (a.live_viewers ?? 0)
          )
        : visible
    return {
      all: sorted,
      live: sorted.filter((v) => v.status === "live"),
      upcoming: sortUpcoming(sorted.filter((v) => v.status === "upcoming")),
    }
  }, [live.data, filter, liveSort])

  const feed = useVideoFeed(
    {
      org: favorites ? undefined : orgName,
      type: tab === "clips" ? "clip" : "stream",
      status: tab === "clips" ? "past" : "past,missing",
      include: tab === "clips" ? "mentions" : "mentions,clips",
      // Only clips carry a language.
      lang: tab === "clips" ? settings.clipLangs.join(",") : undefined,
      to: before ? nextDayIso(before) : undefined,
      // Keeps far-future "missing" frames out of the archive.
      max_upcoming_hours: 1,
    },
    {
      favorites,
      enabled: (tab === "archive" || tab === "clips") && feedEnabled,
    }
  )
  const feedVideos = useMemo(
    () => flattenPages(feed.data?.pages).filter(filter),
    [feed.data, filter]
  )

  const controls = musicTab ? (
    <MusicSearchLink />
  ) : (
    <>
      {tab === "live" && (
        <div className="mr-3 hidden shrink-0 items-center gap-4 xl:flex">
          <LiveSortControl value={liveSort} onChange={setLiveSort} />
          <Button
            variant={settings.collateCollabs ? "secondary" : "ghost"}
            size="sm"
            aria-pressed={settings.collateCollabs}
            title={t("views.home.collateCollabsHint")}
            className="text-xs"
            onClick={() =>
              settings.set("collateCollabs", !settings.collateCollabs)
            }
          >
            <UsersFourIcon />
            {t("views.home.collateCollabs")}
          </Button>
        </div>
      )}
      <FilterPopover
        tab={tab}
        favorites={favorites}
        liveSort={liveSort}
        onLiveSort={setLiveSort}
        before={before}
        onBefore={setBefore}
      />
      <ViewMenu />
    </>
  )

  let content: React.ReactNode
  if (musicTab) {
    content = (
      <Suspense
        fallback={<VideoListSkeleton mode={mode} gridSize={gridSize} />}
      >
        {tab === "radio" ? (
          <MusicRadiosTab favorites={favorites} />
        ) : tab === "playlists" ? (
          <MusicLibraryTab />
        ) : favorites ? (
          <MusicFavoritesTab />
        ) : (
          <MusicHomeTab />
        )}
      </Suspense>
    )
  } else if (
    offline &&
    (tab === "live" ? liveVideos.all : feedVideos).length === 0
  ) {
    content = null
  } else if (favorites && !loggedIn) {
    content = (
      <StateMessage
        icon={<HeartIcon />}
        title={t("component.mainNav.favorites")}
        description={t("views.favorites.promptForAction")}
      >
        <Button nativeButton={false} render={<Link to="/login" />}>
          {t("component.mainNav.login")}
        </Button>
      </StateMessage>
    )
  } else if (favorites && favoritesPending) {
    content = <VideoListSkeleton mode={mode} gridSize={gridSize} />
  } else if (favorites && !hasFavorites) {
    content = (
      <StateMessage
        icon={<HeartIcon />}
        title={t("views.channels.favoritesAreEmpty")}
        description={t("views.favorites.promptForAction")}
      >
        <Button nativeButton={false} render={<Link to="/channel" />}>
          {t("views.favorites.manageFavorites")}
        </Button>
      </StateMessage>
    )
  } else if (tab === "live") {
    if (live.isPending) {
      content = <VideoListSkeleton mode={mode} gridSize={gridSize} />
    } else if (live.isError && !live.data) {
      content = (
        <ErrorMessage error={live.error} onRetry={() => live.refetch()} />
      )
    } else if (liveVideos.all.length === 0) {
      content = (
        <StateMessage
          icon={<TelevisionSimpleIcon />}
          title={t("views.home.noStreams")}
        />
      )
    } else if (mode !== "grid") {
      content = (
        <VideoList
          scope={`${favorites ? "favorites" : "home"}:live`}
          videos={liveVideos.all}
          mode={mode}
          collateCollabs={settings.collateCollabs}
        />
      )
    } else {
      // The grid keeps what is on air apart from what is scheduled.
      content = (
        <>
          {liveVideos.live.length > 0 && (
            <VideoList
              scope={`${favorites ? "favorites" : "home"}:live`}
              discovery={!favorites}
              videos={liveVideos.live}
              collateCollabs={settings.collateCollabs}
              gridSize={gridSize}
            />
          )}
          {liveVideos.live.length > 0 && liveVideos.upcoming.length > 0 && (
            <ScheduleDivider />
          )}
          {liveVideos.upcoming.length > 0 && (
            <section
              aria-labelledby={!favorites ? upcomingHeadingId : undefined}
            >
              {!favorites && (
                <div className="mb-4 flex min-h-8 items-center gap-2.5">
                  <CalendarBlankIcon className="size-5 text-brand" />
                  <h2
                    id={upcomingHeadingId}
                    className="text-sm font-semibold tracking-wide"
                  >
                    {t("views.home.upcomingStreams")}
                  </h2>
                  <span className="text-xs text-muted-foreground tabular-nums">
                    {liveVideos.upcoming.length}
                  </span>
                </div>
              )}
              <VideoList
                scope={`${favorites ? "favorites" : "home"}:upcoming`}
                discovery={!favorites}
                videos={liveVideos.upcoming}
                collateCollabs={settings.collateCollabs}
                gridSize={gridSize}
              />
            </section>
          )}
        </>
      )
    }
  } else if (feed.isPending) {
    content = <VideoListSkeleton mode={mode} gridSize={gridSize} count={24} />
  } else if (feed.isError && !feed.data) {
    content = <ErrorMessage error={feed.error} onRetry={() => feed.refetch()} />
  } else {
    content = (
      <>
        {feedVideos.length === 0 && !feed.hasNextPage ? (
          <StateMessage
            icon={<TelevisionSimpleIcon />}
            title={t("views.home.noVideos")}
          />
        ) : (
          <VideoList
            scope={`${favorites ? "favorites" : "home"}:${tab}`}
            videos={feedVideos}
            mode={mode}
            gridSize={gridSize}
          />
        )}
        <LoadMore
          hasMore={!!feed.hasNextPage}
          loading={feed.isFetchingNextPage}
          onLoadMore={() => void feed.fetchNextPage()}
          auto={scrollMode}
        />
      </>
    )
  }

  return (
    <HomeTabsLayout
      tab={tab}
      liveCount={live.data ? liveVideos.live.length : undefined}
      upcomingCount={live.data ? liveVideos.upcoming.length : undefined}
      controls={controls}
    >
      <OfflineNotice />
      {content}
    </HomeTabsLayout>
  )
}

/** Start of the day after a `YYYY-MM-DD` date: an exclusive upper bound. */
function nextDayIso(date: string): string {
  const [y, m, d] = date.split("-").map(Number)
  return new Date(y, m - 1, d + 1).toISOString()
}
