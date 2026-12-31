import { useMemo, useState, type MouseEvent, type ReactNode } from "react"
import { Link, useLocation } from "react-router"
import { cn } from "cn"

import { ChannelAvatar } from "@/components/common/channel-avatar"
import { MusicSidebar } from "@/components/music/sidebar"
import {
  CalendarPlusIcon,
  CaretDownIcon,
  CoffeeIcon,
  FilesIcon,
  GearSixFillIcon,
  GearSixIcon,
  GlobeIcon,
  HeartFillIcon,
  HeartIcon,
  KeyboardIcon,
  LogoTwitterIcon,
  NotePencilIcon,
  QuestionIcon,
  QueueIcon,
  RobotIcon,
  SquaresFourIcon,
  UsersThreeFillIcon,
  UsersThreeIcon,
  UserPlusIcon,
} from "@/components/icons"
import { Button } from "@/components/ui/button"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarSeparator,
  useSidebar,
} from "@/components/ui/sidebar"
import { useNowMinutes } from "@/hooks/use-now"
import { UI_LANGS } from "@/lib/consts"
import { useT } from "@/lib/i18n"
import { queryClient, useFavorites, useFavoritesLive } from "@/lib/queries"
import { formatAbsolute, formatShortDistance } from "@/lib/time"
import type { ChannelSummary, Video } from "@/lib/types"
import { channelName, isAlwaysOnStream } from "@/lib/video"
import { useAuth } from "@/stores/auth"
import { useOrgStore } from "@/stores/org"
import { useSettings } from "@/stores/settings"
import { BottomPattern } from "./bottom-pattern"
import { OrgSidebar } from "./org-sidebar"

interface NavItem {
  label: string
  to: string
  icon: ReactNode
  activeIcon?: ReactNode
  external?: boolean
  /** A query means another view of the page, which a click should leave. */
  clearsQuery?: boolean
}

/** Scrolls up and refreshes when the page you are already on is clicked. */
function refreshCurrentPage() {
  window.scrollTo({ top: 0, behavior: "smooth" })
  void queryClient.invalidateQueries({ queryKey: ["live"] })
  void queryClient.invalidateQueries({ queryKey: ["videos"] })
}

function NavList({ items }: { items: NavItem[] }) {
  const location = useLocation()
  const { setOpenMobile } = useSidebar()

  return (
    <SidebarMenu>
      {items.map((item) => {
        const path = item.to.split("?")[0]
        const active =
          !item.external &&
          (path === "/"
            ? location.pathname === "/"
            : location.pathname.startsWith(path))
        const onClick = (event: MouseEvent) => {
          setOpenMobile(false)
          if (
            location.pathname === path &&
            !(item.clearsQuery && location.search)
          ) {
            event.preventDefault()
            refreshCurrentPage()
          }
        }
        return (
          <SidebarMenuItem key={item.to}>
            <SidebarMenuButton
              isActive={active}
              tooltip={item.label}
              render={
                item.external ? (
                  <a href={item.to} target="_blank" rel="noopener noreferrer" />
                ) : (
                  <Link to={item.to} onClick={onClick} />
                )
              }
            >
              {active ? (item.activeIcon ?? item.icon) : item.icon}
              <span>{item.label}</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        )
      })}
    </SidebarMenu>
  )
}

interface FavoriteEntry {
  channel: ChannelSummary
  video?: Video
  /** Set when the favorite is a guest on someone else's stream. */
  host?: ChannelSummary
}

/** Upcoming streams further out than this show as plain channels, not countdowns. */
const COUNTDOWN_WINDOW_MS = 32 * 60 * 60 * 1000

function useFavoriteEntries(now: number): FavoriteEntry[] {
  const { favorites } = useFavorites()
  const live = useFavoritesLive()
  const blocked = useSettings((s) => s.blockedChannels)
  const hide247 = useSettings((s) => s.hide247)
  const preferEnglish = useSettings((s) => s.useEnglishName)

  return useMemo(() => {
    const favoriteIds = new Set(favorites.map((f) => f.id))
    const blockedIds = new Set(blocked.map((c) => c.id))
    const streaming = new Map<string, FavoriteEntry>()
    const videos = (live.data ?? []).filter(
      (video) =>
        !(hide247 && isAlwaysOnStream(video)) &&
        (video.status === "live" ||
          video.available_at == null ||
          new Date(video.available_at).getTime() - now <= COUNTDOWN_WINDOW_MS)
    )

    // The list is sorted by start time, so the first hit is the next stream.
    for (const video of videos) {
      const id = video.channel.id
      if (favoriteIds.has(id) && !streaming.has(id)) {
        streaming.set(id, { channel: video.channel, video })
      }
    }
    for (const video of videos) {
      if (blockedIds.has(video.channel.id)) continue
      for (const mention of video.mentions ?? []) {
        if (
          favoriteIds.has(mention.id) &&
          !streaming.has(mention.id) &&
          !blockedIds.has(mention.id)
        ) {
          streaming.set(mention.id, {
            channel: mention,
            video,
            host: video.channel,
          })
        }
      }
    }

    const idle = favorites
      .filter((f) => !streaming.has(f.id))
      .sort((a, b) =>
        channelName(a, preferEnglish).localeCompare(
          channelName(b, preferEnglish)
        )
      )
      .map((channel) => ({ channel }))

    return [...streaming.values(), ...idle]
  }, [favorites, live.data, blocked, hide247, preferEnglish, now])
}

const COLLAPSED_FAVORITES = 8

function FavoritesSection() {
  const { t, lang } = useT()
  const now = useNowMinutes()
  const location = useLocation()
  const { setOpenMobile } = useSidebar()
  const loggedIn = useAuth((s) => !!s.jwt)
  const preferEnglish = useSettings((s) => s.useEnglishName)
  const entries = useFavoriteEntries(now)
  const [expanded, setExpanded] = useState(false)

  const visible =
    expanded || entries.length <= COLLAPSED_FAVORITES
      ? entries
      : entries.slice(0, COLLAPSED_FAVORITES)

  // <SidebarGroup>
  //   <SidebarGroupLabel>{t("component.mainNav.favorites")}</SidebarGroupLabel>
  //   <SidebarGroupContent>
  return entries.length === 0 ? (
    <div className="flex flex-col items-start gap-2 px-3 pb-2 text-xs text-muted-foreground group-data-[collapsible=icon]:hidden">
      {loggedIn
        ? t("views.channels.favoritesAreEmpty")
        : t("views.app.loginCallToAction")}
      <Button
        nativeButton={false}
        variant="outline"
        size="sm"
        render={
          <Link
            to={loggedIn ? "/channel" : "/login"}
            onClick={() => setOpenMobile(false)}
          />
        }
      >
        {loggedIn
          ? t("views.favorites.manageFavorites")
          : t("component.mainNav.login")}
      </Button>
    </div>
  ) : (
    <SidebarMenu className="max-h-[30vh] overflow-x-hidden overflow-y-auto">
      {visible.map(({ channel, video, host }) => {
        const isLive = video?.status === "live"
        const name = channelName(channel, preferEnglish)
        const to = `/channel/${channel.id}`
        return (
          <SidebarMenuItem key={`${channel.id}${video?.id ?? ""}`}>
            <SidebarMenuButton
              isActive={location.pathname.startsWith(to)}
              tooltip={name}
              className="group-data-[collapsible=icon]:pl-0.5!"
              render={<Link to={to} onClick={() => setOpenMobile(false)} />}
            >
              <ChannelAvatar
                channel={channel}
                size={24}
                live={isLive}
                className={cn(isLive && "ring-offset-1")}
              />
              <span className="line-clamp-1 flex-1">{name}</span>
              {video?.available_at && (
                <time
                  dateTime={new Date(video.available_at).toISOString()}
                  title={formatAbsolute(video.available_at, lang)}
                  className={cn(
                    "flex shrink-0 items-center gap-1 text-xs tabular-nums",
                    isLive ? "font-medium text-live" : "text-muted-foreground"
                  )}
                >
                  {host && <ChannelAvatar channel={host} size={16} />}
                  {formatShortDistance(video.available_at, now)}
                </time>
              )}
            </SidebarMenuButton>
          </SidebarMenuItem>
        )
      })}
      {entries.length > COLLAPSED_FAVORITES && (
        <SidebarMenuItem className="sticky bottom-0 z-10 bg-sidebar py-0.5">
          <SidebarMenuButton
            className="text-muted-foreground"
            tooltip={
              expanded
                ? t("component.description.showLess")
                : t("views.favorites.showall")
            }
            onClick={() => setExpanded(!expanded)}
          >
            <CaretDownIcon
              className={cn("transition-transform", expanded && "rotate-180")}
            />
            <span>
              {expanded
                ? t("component.description.showLess")
                : t("views.favorites.showall")}
            </span>
          </SidebarMenuButton>
        </SidebarMenuItem>
      )}
    </SidebarMenu>
  )

  //   </SidebarGroupContent>
  // </SidebarGroup>
}

export function AppSidebar() {
  const { t } = useT()
  const orgName = useOrgStore((s) => s.currentOrg.name)
  const lang = useSettings((s) => s.lang)
  const [showTools, setShowTools] = useState(false)

  const favoritesNav: NavItem[] = [
    {
      label: t("component.mainNav.favorites"),
      to: "/favorites",
      icon: <HeartIcon />,
      activeIcon: <HeartFillIcon />,
    },
  ]
  const main: NavItem[] = [
    {
      label: t("component.mainNav.multiview"),
      to: "/multiview",
      icon: <SquaresFourIcon />,
    },
    {
      label: t("component.mainNav.channels"),
      to: `/channel?${new URLSearchParams({ org: orgName })}`,
      icon: <UsersThreeIcon />,
      activeIcon: <UsersThreeFillIcon />,
    },
    {
      label: t("component.mainNav.playlist"),
      to: "/playlist",
      icon: <QueueIcon />,
    },
  ]
  const site: NavItem[] = [
    {
      label: t("component.mainNav.about"),
      to: "/about",
      icon: <QuestionIcon />,
    },
    {
      label: t("component.mainNav.settings"),
      to: "/settings",
      icon: <GearSixIcon />,
      activeIcon: <GearSixFillIcon />,
    },
  ]
  const tools: NavItem[] = [
    {
      label: t("views.about.add_my_channel"),
      to: "/addChannel",
      icon: <UserPlusIcon />,
    },
    {
      label: t("placeholderForm.create"),
      to: "/add_placeholder",
      icon: <CalendarPlusIcon />,
      clearsQuery: true,
    },
    { label: "TL Client", to: "/tlclient", icon: <KeyboardIcon /> },
    { label: "Script Editor", to: "/scripteditor", icon: <NotePencilIcon /> },
    { label: "Script Manager", to: "/scriptmanager", icon: <FilesIcon /> },
    { label: "Relay Bot Setting", to: "/relaybot", icon: <RobotIcon /> },
  ]

  return (
    <Sidebar
      collapsible="icon"
      className="top-(--header-offset) bottom-(--music-player-height,0px) h-auto! **:data-[slot=sidebar-inner]:pb-safe"
    >
      <BottomPattern className="absolute bottom-0 left-0" />
      <SidebarContent className="relative gap-0">
        <OrgSidebar />
        <SidebarSeparator className="mx-0" />
        <SidebarGroup>
          <SidebarGroupContent className="flex flex-col gap-2">
            <NavList items={favoritesNav} />
            <FavoritesSection />
          </SidebarGroupContent>
        </SidebarGroup>

        <SidebarSeparator className="mx-0" />

        <SidebarGroup>
          <SidebarGroupContent>
            <NavList items={main} />
          </SidebarGroupContent>
        </SidebarGroup>
        <SidebarSeparator className="mx-0" />
        <MusicSidebar />
        <SidebarSeparator className="mx-0" />
        <SidebarGroup>
          <SidebarGroupContent className="flex flex-col gap-1">
            <NavList items={site} />
            {showTools && <NavList items={tools} />}
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton
                  size="sm"
                  className="text-muted-foreground"
                  aria-expanded={showTools}
                  tooltip={
                    showTools
                      ? t("component.description.showLess")
                      : t("component.description.showMore")
                  }
                  onClick={() => setShowTools(!showTools)}
                >
                  <CaretDownIcon
                    className={cn(
                      "transition-transform",
                      showTools && "rotate-180"
                    )}
                  />
                  <span>
                    {showTools
                      ? t("component.description.showLess")
                      : t("component.description.showMore")}
                  </span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      {SidebarBottoms(lang)}
    </Sidebar>
  )
}

function SidebarBottoms(lang: string) {
  return (
    <SidebarFooter className="relative flex-row items-center gap-1 border-t px-3 py-1.5 text-xs text-muted-foreground group-data-[collapsible=icon]:hidden">
      <a
        href="https://twitter.com/holodex"
        target="_blank"
        rel="noopener noreferrer"
        title="Twitter"
        className="rounded-md p-1 hover:text-foreground"
      >
        <LogoTwitterIcon className="size-4" />
      </a>
      <a
        href="https://ko-fi.com/holodex"
        target="_blank"
        rel="noopener noreferrer"
        title="Support Holodex (Ko-fi)"
        className="rounded-md p-1 hover:text-foreground"
      >
        <CoffeeIcon className="size-4" />
      </a>
      <span className="shrink-0 mx-auto">© Holodex</span>
      <Link
        to="/settings"
        className="ml-auto flex min-w-0 items-center gap-1 rounded-md p-1 hover:text-foreground"
      >
        <GlobeIcon className="size-3.5 shrink-0" />
        <span className="truncate">
          {UI_LANGS.find((l) => l.val === lang)?.display ?? "English"}
        </span>
      </Link>
    </SidebarFooter>
  )
}
