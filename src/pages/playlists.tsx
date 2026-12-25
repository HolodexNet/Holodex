import { useState } from "react"
import { Link } from "react-router"

import { ErrorMessage, StateMessage } from "@/components/common/state-message"
import {
  ClockCounterClockwiseIcon,
  MagnifyingGlassIcon,
  PlayIcon,
  PlaylistIcon,
  PlusIcon,
} from "@/components/icons"
import { PageShell } from "@/components/layout/page-shell"
import { PauseIcon } from "@/components/music/player/icons"
import { PlaylistCover } from "@/components/playlist/playlist-cover"
import { PlaylistMenu } from "@/components/playlist/playlist-menu"
import { usePlaylistActions } from "@/components/playlist/use-playlist-actions"
import { Button } from "@/components/ui/button"
import { Callout } from "@/components/ui/callout"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import { useDocumentTitle } from "@/hooks/use-document-title"
import { useNowMinutes } from "@/hooks/use-now"
import { useT } from "@/lib/i18n"
import { playlistSourceId } from "@/lib/playlists/playback"
import { playlistPath, useSavedPlaylists } from "@/lib/playlists/queries"
import { formatDistance } from "@/lib/time"
import type { SavedPlaylistSummary } from "@/lib/types"
import { useAuth } from "@/stores/auth"
import { readLegacyState } from "@/stores/legacy"
import { useMusicPlayer } from "@/stores/music-player"
import { usePlaylistDialog } from "@/stores/playlist-dialog"
import { useUi } from "@/stores/ui"

const gridClass =
  "grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-[repeat(auto-fill,minmax(14rem,1fr))]"

/** Fewer playlists than this fit on a screen, and need no filter. */
const FILTER_FROM = 10

export default function PlaylistsPage() {
  const { t } = useT()
  const loggedIn = useAuth((s) => !!s.user)
  const lists = useSavedPlaylists()
  const [filter, setFilter] = useState("")
  useDocumentTitle(t("musicdex.library.yourPlaylists"))

  if (!loggedIn)
    return (
      <StateMessage
        icon={<PlaylistIcon />}
        title={t("playlists.logIn")}
        description={t("playlists.logInHint")}
      >
        <Button nativeButton={false} render={<Link to="/login" />}>
          {t("component.mainNav.login")}
        </Button>
      </StateMessage>
    )

  const create = () =>
    usePlaylistDialog.getState().open({ type: "create", videos: [] })
  const query = filter.trim().toLowerCase()
  const shown = lists.data?.filter((playlist) =>
    playlist.name.toLowerCase().includes(query)
  )

  return (
    <PageShell width="6xl" className="gap-6 in-data-music-playing:pb-64">
      <header className="flex flex-wrap items-center gap-3">
        <h1 className="mr-auto text-2xl font-semibold">
          {t("musicdex.library.yourPlaylists")}
        </h1>
        {(lists.data?.length ?? 0) >= FILTER_FROM && (
          <InputGroup className="w-56 max-sm:order-last max-sm:w-full">
            <InputGroupAddon>
              <MagnifyingGlassIcon />
            </InputGroupAddon>
            <InputGroupInput
              type="search"
              value={filter}
              placeholder={t("playlists.filterLists")}
              aria-label={t("playlists.filterLists")}
              onChange={(event) => setFilter(event.target.value)}
            />
          </InputGroup>
        )}
        <Button onClick={create}>
          <PlusIcon data-icon="inline-start" />
          {t("component.playlist.menu.new-playlist")}
        </Button>
      </header>

      <LegacyPlaylist />

      {lists.isPending ? (
        <div className={gridClass} aria-hidden="true">
          {Array.from({ length: 8 }, (_, index) => (
            <div key={index} className="space-y-2.5">
              <Skeleton className="aspect-video rounded-xl" />
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className="h-3.5 w-1/2" />
            </div>
          ))}
        </div>
      ) : !shown ? (
        <ErrorMessage
          error={lists.error}
          onRetry={() => void lists.refetch()}
        />
      ) : shown.length ? (
        <ul className={gridClass}>
          {shown.map((playlist) => (
            <PlaylistCard key={playlist.id} playlist={playlist} />
          ))}
        </ul>
      ) : query ? (
        <p className="py-12 text-center text-sm text-muted-foreground">
          {t("playlists.noMatches", { query: filter.trim() })}
        </p>
      ) : (
        <StateMessage
          icon={<PlaylistIcon />}
          title={t("playlists.emptyLibrary")}
          description={t("playlists.emptyLibraryHint")}
        />
      )}
    </PageShell>
  )
}

function PlaylistCard({ playlist }: { playlist: SavedPlaylistSummary }) {
  const translator = useT()
  const { t, tc } = translator
  const now = useNowMinutes()
  const { play } = usePlaylistActions()
  const [loading, setLoading] = useState(false)
  const active = useMusicPlayer(
    (s) => s.source?.id === playlistSourceId(playlist.id) && !!s.current
  )
  const playing = useMusicPlayer((s) => active && s.playing)

  const { id, name, video_ids: videoIds, video_count: count } = playlist
  const label = t(
    playing ? "musicdex.common.pauseLabel" : "musicdex.common.playLabel",
    { title: name }
  )
  const togglePlay = async () => {
    if (active) {
      useMusicPlayer.getState().toggle()
      return
    }
    setLoading(true)
    await play(id)
    setLoading(false)
  }

  return (
    <li className="group/reveal flex min-w-0 flex-col gap-2.5">
      <div className="relative">
        <Link to={playlistPath(id)} tabIndex={-1} aria-hidden="true">
          <PlaylistCover videoIds={videoIds ?? []} />
        </Link>
        {!!videoIds?.length && (
          <Button
            size="icon"
            className={
              active || loading
                ? "absolute right-2 bottom-2"
                : "absolute right-2 bottom-2 reveal-on-hover"
            }
            disabled={loading}
            aria-label={label}
            title={label}
            onClick={() => void togglePlay()}
          >
            {loading ? <Spinner /> : playing ? <PauseIcon /> : <PlayIcon />}
          </Button>
        )}
      </div>
      <div className="flex gap-1">
        <div className="min-w-0 flex-1 space-y-0.5">
          <Link
            to={playlistPath(id)}
            title={name}
            className="line-clamp-2 text-sm leading-snug font-medium wrap-anywhere outline-none hover:text-brand focus-visible:underline"
          >
            {name}
          </Link>
          <p className="text-[13px] text-muted-foreground">
            {count !== undefined && <>{tc("playlists.videos", count)} • </>}
            {t("playlists.updated", {
              time: formatDistance(playlist.updated_at, translator, now),
            })}
          </p>
        </div>
        <PlaylistMenu
          playlist={playlist}
          className="-mr-1.5 shrink-0 text-muted-foreground reveal-on-hover"
        />
      </div>
    </li>
  )
}

/**
 * The previous UI kept one playlist in the browser until it was saved. Anyone
 * who left one behind can still put it in their account.
 */
function LegacyPlaylist() {
  const { t, tc } = useT()
  const dismissed = useUi((s) => s.legacyPlaylistDismissed)
  const dismiss = useUi((s) => s.dismissLegacyPlaylist)
  const playlist = readLegacyState()?.playlist?.active
  const videos = playlist?.videos
  if (dismissed || !videos?.length || playlist?.id) return null
  const name = playlist?.name || t("component.mainNav.playlist")
  return (
    <Callout className="items-center">
      <ClockCounterClockwiseIcon />
      <p className="min-w-0 flex-1 wrap-anywhere">
        {tc("playlists.legacy", videos.length, { name })}
      </p>
      <Button
        size="sm"
        onClick={() =>
          usePlaylistDialog
            .getState()
            .open({ type: "create", videos, name, onCreated: dismiss })
        }
      >
        {t("playlists.legacySave")}
      </Button>
      <Button size="sm" variant="ghost" onClick={dismiss}>
        {t("playlists.legacyDismiss")}
      </Button>
    </Callout>
  )
}
