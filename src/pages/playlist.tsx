import { useState } from "react"
import { Link, useParams } from "react-router"

import { ErrorMessage, StateMessage } from "@/components/common/state-message"
import {
  ArrowLeftIcon,
  CheckIcon,
  CopyIcon,
  MagnifyingGlassIcon,
  PlayIcon,
  PlaylistIcon,
  SortAscendingIcon,
  TrashIcon,
} from "@/components/icons"
import { PageShell } from "@/components/layout/page-shell"
import { PauseIcon, ShuffleIcon } from "@/components/music/player/icons"
import { PlaylistCover } from "@/components/playlist/playlist-cover"
import { PlaylistMenu } from "@/components/playlist/playlist-menu"
import { PlaylistRow } from "@/components/playlist/playlist-row"
import { usePlaylistActions } from "@/components/playlist/use-playlist-actions"
import { useRowReorder } from "@/components/playlist/use-row-reorder"
import { SelectionScope } from "@/components/selection/selection-scope"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group"
import { Skeleton } from "@/components/ui/skeleton"
import { useDocumentTitle } from "@/hooks/use-document-title"
import { ApiError } from "@/lib/api"
import { useT } from "@/lib/i18n"
import {
  moveItem,
  PLAYLIST_SORTS,
  sortVideos,
  type PlaylistSort,
} from "@/lib/playlists/edits"
import { playlistSourceId, playVideos } from "@/lib/playlists/playback"
import {
  editPlaylist,
  useOwnsPlaylist,
  usePlaylistStatus,
  useSavedPlaylist,
} from "@/lib/playlists/queries"
import type { SavedPlaylist, Video } from "@/lib/types"
import { channelName } from "@/lib/video"
import { useAuth } from "@/stores/auth"
import { useMusicPlayer } from "@/stores/music-player"
import { usePlaylistDialog } from "@/stores/playlist-dialog"
import { useSelection } from "@/stores/selection"
import { useSettings } from "@/stores/settings"
import { NotFoundPage } from "./not-ready"

const layoutClass =
  "gap-6 in-data-music-playing:pb-64 lg:grid lg:grid-cols-[17rem_minmax(0,1fr)] lg:items-start lg:gap-10"

/** Shorter lists fit on a screen or two, where a filter is only in the way. */
const FILTER_FROM = 12

const SORT_LABELS: Record<PlaylistSort, string> = {
  newest: "views.search.sort.newest",
  oldest: "views.search.sort.oldest",
  longest: "views.search.sort.longest",
  shortest: "views.search.sort.shortest",
  title: "playlists.sortTitle",
  channel: "playlists.sortChannel",
}

export default function PlaylistPage() {
  const id = Number(useParams().id)
  if (!Number.isSafeInteger(id) || id < 1) return <NotFoundPage />
  return <PlaylistDetail key={id} id={id} />
}

function PlaylistDetail({ id }: { id: number }) {
  const { t } = useT()
  const query = useSavedPlaylist(id)
  const playlist = query.data
  const owner = useOwnsPlaylist(playlist)
  const missing = query.error instanceof ApiError && query.error.status === 404
  useDocumentTitle(playlist?.name ?? t("component.mainNav.playlist"))

  if (missing)
    return (
      <StateMessage
        icon={<PlaylistIcon />}
        title={t("playlists.notFound")}
        description={t("playlists.notFoundHint")}
      >
        <Button nativeButton={false} render={<Link to="/playlist" />}>
          {t("playlists.all")}
        </Button>
      </StateMessage>
    )
  if (query.isPending) return <PlaylistSkeleton />
  if (!playlist)
    return (
      <ErrorMessage error={query.error} onRetry={() => void query.refetch()} />
    )

  return (
    <PageShell width="6xl" className={layoutClass}>
      <PlaylistHeader playlist={playlist} owner={owner} />
      {playlist.videos.length ? (
        <PlaylistVideos playlist={playlist} owner={owner} />
      ) : (
        <StateMessage
          icon={<PlaylistIcon />}
          title={t("playlists.empty")}
          description={owner && t("playlists.emptyHint")}
        >
          {owner && (
            <Button nativeButton={false} render={<Link to="/search" />}>
              <MagnifyingGlassIcon data-icon="inline-start" />
              {t("playlists.findVideos")}
            </Button>
          )}
        </StateMessage>
      )}
    </PageShell>
  )
}

function SaveStatus({ id }: { id: number }) {
  const { t } = useT()
  const status = usePlaylistStatus((s) => s[id])
  return (
    <span role="status" className="text-foreground">
      {status === "saving" && t("playlists.saving")}
      {status === "failed" && t("views.playlist.playlist-is-modified")}
    </span>
  )
}

function PlaylistHeader({
  playlist,
  owner,
}: {
  playlist: SavedPlaylist
  owner: boolean
}) {
  const { t, tc } = useT()
  const { id, videos } = playlist
  const loggedIn = useAuth((s) => !!s.user)
  const active = useMusicPlayer(
    (s) => s.source?.id === playlistSourceId(id) && !!s.current
  )
  const playing = useMusicPlayer((s) => active && s.playing)

  const minutes = Math.round(
    videos.reduce((sum, video) => sum + (video.duration ?? 0), 0) / 60
  )
  const unavailable = videos.filter((video) => video.status === "missing")

  return (
    <header className="flex flex-col gap-4 lg:sticky lg:top-[calc(var(--header-height)+env(safe-area-inset-top,0px)+1.5rem)]">
      <Link
        to="/playlist"
        className="flex items-center gap-1.5 self-start rounded-md text-sm text-muted-foreground focus-ring-sm hover:text-foreground"
      >
        <ArrowLeftIcon className="size-4" />
        {t("playlists.all")}
      </Link>
      <div className="flex gap-4 lg:flex-col">
        <PlaylistCover
          videoIds={videos.slice(0, 4).map((video) => video.id)}
          className="w-32 self-start sm:w-56 lg:w-full"
        />
        <div className="min-w-0 flex-1 space-y-1">
          <h1 className="text-xl font-semibold wrap-anywhere sm:text-2xl lg:text-xl">
            {playlist.name}
          </h1>
          <p className="flex flex-wrap gap-x-2 text-sm text-muted-foreground">
            <span>{tc("playlists.videos", videos.length)}</span>
            {minutes > 0 && (
              <span>
                {minutes >= 60 &&
                  `${t("musicdex.playlist.durationHours", { hours: Math.floor(minutes / 60) })} `}
                {t("musicdex.playlist.durationMinutes", {
                  minutes: minutes % 60,
                })}
              </span>
            )}
            <SaveStatus id={id} />
          </p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          disabled={!videos.length}
          onClick={() =>
            active
              ? useMusicPlayer.getState().toggle()
              : playVideos(videos, { playlist })
          }
        >
          {playing ? (
            <PauseIcon data-icon="inline-start" />
          ) : (
            <PlayIcon data-icon="inline-start" />
          )}
          {playing ? t("views.multiview.pause") : t("playlists.play")}
        </Button>
        <Button
          variant="outline"
          disabled={videos.length < 2}
          onClick={() => playVideos(videos, { playlist, shuffle: true })}
        >
          <ShuffleIcon data-icon="inline-start" />
          {t("musicdex.player.shuffle")}
        </Button>
        {!owner && loggedIn && videos.length > 0 && (
          <Button
            variant="outline"
            onClick={() =>
              usePlaylistDialog
                .getState()
                .open({ type: "create", videos, name: playlist.name })
            }
          >
            <CopyIcon data-icon="inline-start" />
            {t("playlists.saveCopy")}
          </Button>
        )}
        <PlaylistMenu
          playlist={playlist}
          owner={owner}
          variant="outline"
          size="icon"
        >
          {unavailable.length > 0 && (
            <RemoveUnavailable playlist={playlist} videos={unavailable} />
          )}
        </PlaylistMenu>
      </div>
    </header>
  )
}

function RemoveUnavailable({
  playlist,
  videos,
}: {
  playlist: SavedPlaylist
  videos: Video[]
}) {
  const { tc } = useT()
  const { remove } = usePlaylistActions()
  return (
    <DropdownMenuItem onClick={() => remove(playlist, videos)}>
      <TrashIcon className="text-muted-foreground" />
      {tc("playlists.removeUnavailable", videos.length)}
    </DropdownMenuItem>
  )
}

function PlaylistVideos({
  playlist,
  owner,
}: {
  playlist: SavedPlaylist
  owner: boolean
}) {
  const { t } = useT()
  const { id, videos } = playlist
  const preferEnglish = useSettings((s) => s.useEnglishName)
  const selecting = useSelection((s) => s.selecting)
  const { remove, sort } = usePlaylistActions()
  const [filter, setFilter] = useState("")
  const [announcement, setAnnouncement] = useState("")

  const move = (from: number, to: number) => {
    void editPlaylist(id, {
      type: "order",
      ids: moveItem(videos, from, to).map((video) => video.id),
    })
    setAnnouncement(
      t("playlists.moved", { position: to + 1, total: videos.length })
    )
  }
  const reorder = useRowReorder(videos, move)

  // Not inline in the list: rows only sit out a drag if their props stay equal.
  const moveToEdge = (from: number, edge: "top" | "bottom") =>
    move(from, edge === "top" ? 0 : videos.length - 1)
  const playFrom = (video: Video) =>
    playVideos(videos, { startId: video.id, playlist })
  const removeOne = (video: Video) => remove(playlist, [video])

  const query = filter.trim().toLowerCase()
  const matches = (video: Video) =>
    [video.title, video.channel.name, video.channel.english_name].some((text) =>
      text?.toLowerCase().includes(query)
    )
  const rows = reorder.items
    .map((video, index) => ({ video, index }))
    .filter(({ video }) => !query || matches(video))
  const shown = rows.map(({ video }) => video)
  const showFilter = videos.length >= FILTER_FROM || !!filter

  return (
    <section aria-label={playlist.name} className="flex min-w-0 flex-col gap-3">
      <div className="flex items-center gap-2">
        {showFilter && (
          <InputGroup className="max-w-xs">
            <InputGroupAddon>
              <MagnifyingGlassIcon />
            </InputGroupAddon>
            <InputGroupInput
              type="search"
              value={filter}
              placeholder={t("tlClient.setup.filter")}
              aria-label={t("tlClient.setup.filter")}
              onChange={(event) => setFilter(event.target.value)}
            />
          </InputGroup>
        )}
        <div className="ml-auto flex shrink-0 items-center gap-1">
          {owner && videos.length > 1 && (
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={t("musicdex.search.sort")}
                  />
                }
              >
                <SortAscendingIcon data-icon="inline-start" />
                <span className="max-sm:hidden">
                  {t("musicdex.search.sort")}
                </span>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-44">
                {PLAYLIST_SORTS.map((by) => (
                  <DropdownMenuItem
                    key={by}
                    onClick={() =>
                      sort(
                        id,
                        sortVideos(videos, by, (video) =>
                          channelName(video.channel, preferEnglish)
                        )
                      )
                    }
                  >
                    {t(SORT_LABELS[by])}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
          <Button
            variant="ghost"
            size="sm"
            aria-label={t(selecting ? "selection.done" : "selection.start")}
            onClick={() => {
              const selection = useSelection.getState()
              if (selecting) selection.exit()
              else selection.enter()
            }}
          >
            <CheckIcon data-icon="inline-start" />
            <span className="max-sm:hidden">
              {t(selecting ? "selection.done" : "selection.start")}
            </span>
          </Button>
        </div>
      </div>

      {rows.length ? (
        <SelectionScope id={`playlist:${id}`} videos={shown}>
          <ol className={reorder.dragging ? "select-none" : undefined}>
            {rows.map(({ video, index }) => (
              <PlaylistRow
                key={video.id}
                playlistId={id}
                video={video}
                index={index}
                last={index === videos.length - 1}
                editable={owner}
                movable={owner && !query && videos.length > 1}
                dragging={reorder.dragging}
                dragged={reorder.draggedIndex === index}
                shift={reorder.shiftOf(index)}
                onPlay={playFrom}
                onRemove={removeOne}
                onMove={move}
                onMoveToEdge={moveToEdge}
                onGrab={reorder.start}
              />
            ))}
          </ol>
        </SelectionScope>
      ) : (
        <p className="py-12 text-center text-sm text-muted-foreground">
          {t("playlists.noMatches", { query: filter.trim() })}
        </p>
      )}
      <div role="status" className="sr-only">
        {announcement}
      </div>
    </section>
  )
}

function PlaylistSkeleton() {
  return (
    <PageShell width="6xl" className={layoutClass} aria-hidden="true">
      <div className="flex gap-4 lg:mt-9 lg:flex-col">
        <Skeleton className="aspect-video w-32 rounded-xl sm:w-56 lg:w-full" />
        <div className="flex-1 space-y-2">
          <Skeleton className="h-6 w-4/5" />
          <Skeleton className="h-4 w-1/2" />
        </div>
      </div>
      <div className="flex flex-col gap-3 lg:mt-9">
        {Array.from({ length: 8 }, (_, index) => (
          <div key={index} className="flex h-16 items-center gap-3 px-2">
            <Skeleton className="ml-9 h-full w-28 rounded-lg" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className="h-3.5 w-1/3" />
            </div>
          </div>
        ))}
      </div>
    </PageShell>
  )
}
