import { useMatch } from "react-router"

import { PlayIcon, PlaylistIcon, TrashIcon } from "@/components/icons"
import { PlaylistMenuItems } from "@/components/playlist/playlist-menu-items"
import { usePlaylistActions } from "@/components/playlist/use-playlist-actions"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { useT } from "@/lib/i18n"
import { playVideos } from "@/lib/playlists/playback"
import { useOwnsPlaylist, useSavedPlaylist } from "@/lib/playlists/queries"
import type { SelectedVideo } from "@/lib/selection"
import type { Video } from "@/lib/types"
import { useSelection } from "@/stores/selection"

/** Takes the videos off the selection, and leaves select mode once it's empty. */
function finishSelection(entries: readonly SelectedVideo[]) {
  const selection = useSelection.getState()
  selection.removeCompleted(entries)
  if (!Object.keys(useSelection.getState().items).length) selection.exit()
}

function RemoveFromCurrent({
  id,
  videos,
  onRemoved,
}: {
  id: number
  videos: readonly Video[]
  onRemoved: () => void
}) {
  const { t } = useT()
  const playlist = useSavedPlaylist(id).data
  const owner = useOwnsPlaylist(playlist)
  const { remove } = usePlaylistActions()
  if (!playlist || !owner) return null
  return (
    <>
      <DropdownMenuItem
        variant="destructive"
        onClick={() => {
          remove(playlist, videos)
          onRemoved()
        }}
      >
        <TrashIcon />
        {t("playlists.remove")}
      </DropdownMenuItem>
      <DropdownMenuSeparator />
    </>
  )
}

export function SelectionPlaylistMenu({
  entries,
}: {
  entries: readonly SelectedVideo[]
}) {
  const { t } = useT()
  const current = Number(useMatch("/playlist/:id")?.params.id)
  const videos = entries.map((entry) => entry.video)
  const finish = () => finishSelection(entries)

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        disabled={!entries.length}
        render={<Button variant="secondary" size="sm" />}
      >
        <PlaylistIcon data-icon="inline-start" />
        {t("component.mainNav.playlist")}
      </DropdownMenuTrigger>
      <DropdownMenuContent
        side="top"
        align="center"
        className="w-72 max-w-[calc(100vw-2rem)]"
      >
        <DropdownMenuItem onClick={() => playVideos(videos)}>
          <PlayIcon className="text-muted-foreground" />
          {t("playlists.playSelected")}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        {current > 0 && (
          <RemoveFromCurrent id={current} videos={videos} onRemoved={finish} />
        )}
        <PlaylistMenuItems videos={videos} onAdded={finish} />
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
