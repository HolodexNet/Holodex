import { Link, useLocation } from "react-router"
import { cn } from "cn"

import {
  HeartFillIcon,
  HeartIcon,
  HouseFillIcon,
  HouseIcon,
  MagnifyingGlassIcon,
  MusicNotesFillIcon,
  PlaylistIcon,
  UsersThreeFillIcon,
  UsersThreeIcon,
} from "@/components/icons"
import { useT } from "@/lib/i18n"
import { isMusicPath } from "@/lib/music-route"
import { queryClient } from "@/lib/queries"

/** Thumb-reach navigation for phones; the sidebar covers larger screens. */
export function BottomNav() {
  const { t } = useT()
  const location = useLocation()
  const music = isMusicPath(location.pathname)

  const items = music
    ? [
        {
          label: "Musicdex",
          to: "/#music",
          icon: <MusicNotesFillIcon />,
          activeIcon: <MusicNotesFillIcon />,
        },
        {
          label: t("component.mainNav.favorites"),
          to: "/favorites#music",
          icon: <HeartIcon />,
          activeIcon: <HeartFillIcon />,
        },
        {
          label: "Music search",
          to: "/music/search",
          icon: <MagnifyingGlassIcon />,
          activeIcon: <MagnifyingGlassIcon />,
        },
        {
          label: "Musicdex Playlists",
          to: "/#playlists",
          icon: <PlaylistIcon />,
          activeIcon: <PlaylistIcon />,
        },
      ]
    : [
        {
          label: t("component.mainNav.home"),
          to: "/",
          icon: <HouseIcon />,
          activeIcon: <HouseFillIcon />,
        },
        {
          label: t("component.mainNav.favorites"),
          to: "/favorites",
          icon: <HeartIcon />,
          activeIcon: <HeartFillIcon />,
        },
        {
          label: t("component.mainNav.channels"),
          to: "/channel",
          icon: <UsersThreeIcon />,
          activeIcon: <UsersThreeFillIcon />,
        },
        {
          label: t("component.mainNav.playlist"),
          to: "/playlist",
          icon: <PlaylistIcon />,
          activeIcon: <PlaylistIcon />,
        },
      ]

  return (
    <nav className="bottom-nav fixed inset-x-0 bottom-0 z-40 border-t bg-header pr-(--nav-right) pb-safe pl-(--nav-left) md:hidden">
      <ul className="flex h-14">
        {items.map((item) => {
          const active =
            item.to === "/" || item.to === "/music"
              ? location.pathname === item.to ||
                (item.to === "/music" &&
                  location.pathname.startsWith("/music/org/"))
              : location.pathname.startsWith(item.to)
          return (
            <li key={item.to} className="flex-1">
              <Link
                to={item.to}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex h-full flex-col items-center justify-center gap-0.5 text-[11px] outline-none focus-visible:bg-foreground/5 [&>svg]:size-5.5",
                  active ? "font-medium text-brand" : "text-muted-foreground"
                )}
                onClick={(event) => {
                  if (location.pathname !== item.to) return
                  event.preventDefault()
                  window.scrollTo({ top: 0, behavior: "smooth" })
                  void queryClient.invalidateQueries({
                    queryKey: [music ? "musicdex" : "live"],
                  })
                }}
              >
                {active ? item.activeIcon : item.icon}
                <span className="max-w-full truncate px-1">{item.label}</span>
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
