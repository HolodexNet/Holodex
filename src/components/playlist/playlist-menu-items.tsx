import { Link } from "react-router"

import { PlusIcon, SignInIcon } from "@/components/icons"
import {
  DropdownMenuCheckboxItem,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu"
import { useT } from "@/lib/i18n"
import {
  usePlaylistMembership,
  useSavedPlaylists,
} from "@/lib/playlists/queries"
import type { Video } from "@/lib/types"
import { useAuth } from "@/stores/auth"
import { usePlaylistDialog } from "@/stores/playlist-dialog"
import { usePlaylistActions } from "./use-playlist-actions"

/**
 * The account's playlists as menu items that add the videos to them. For a
 * single video they are checkboxes, which also take it out again.
 */
export function PlaylistMenuItems({
  videos,
  toggle = false,
  onAdded,
}: {
  videos: readonly Video[]
  toggle?: boolean
  onAdded?: () => void
}) {
  const { t } = useT()
  const loggedIn = useAuth((s) => !!s.user)
  const lists = useSavedPlaylists()
  const membership = usePlaylistMembership(toggle ? videos[0]?.id : undefined)
  const { add, remove } = usePlaylistActions()

  if (!loggedIn)
    return (
      <DropdownMenuItem render={<Link to="/login" />}>
        <SignInIcon className="text-muted-foreground" />
        {t("playlists.logIn")}
      </DropdownMenuItem>
    )

  return (
    <>
      <DropdownMenuItem
        onClick={() =>
          usePlaylistDialog
            .getState()
            .open({ type: "create", videos, onCreated: onAdded })
        }
      >
        <PlusIcon className="text-muted-foreground" />
        {t("component.playlist.menu.new-playlist")}
      </DropdownMenuItem>
      {!lists.data ? (
        <DropdownMenuItem disabled>
          {lists.isError
            ? t("musicdex.playlists.loadPlaylistsFailed")
            : t("musicdex.playlists.loadingPlaylists")}
        </DropdownMenuItem>
      ) : (
        lists.data.length > 0 && <DropdownMenuSeparator className="mx-1.5" />
      )}
      {lists.data?.map((playlist) => {
        const name = <span className="min-w-0 truncate">{playlist.name}</span>
        const addVideos = async () => {
          if (await add(playlist, videos)) onAdded?.()
        }
        if (!toggle)
          return (
            <DropdownMenuItem
              key={playlist.id}
              onClick={() => void addVideos()}
            >
              {name}
            </DropdownMenuItem>
          )
        const contains = membership.data?.includes(playlist.id) ?? false
        return (
          <DropdownMenuCheckboxItem
            key={playlist.id}
            className="rounded-lg"
            closeOnClick
            checked={contains}
            onCheckedChange={() =>
              contains ? remove(playlist, videos) : void addVideos()
            }
          >
            {name}
          </DropdownMenuCheckboxItem>
        )
      })}
    </>
  )
}
