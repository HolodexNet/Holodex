import { useState, type FormEvent } from "react"
import { Link, useNavigate, useParams } from "react-router"
import { useMutation, useQuery } from "@tanstack/react-query"
import { toast } from "sonner"
import {
  ArrowDownIcon,
  ArrowUpIcon,
  PlayIcon,
  TrashIcon,
  StarIcon,
  StarFillIcon,
  CaretRightIcon,
} from "@/components/icons"
import { PauseIcon, ShuffleIcon } from "@/components/music/player/icons"
import { MusicArtwork } from "@/components/music/artwork"
import { AddToQueueButton } from "@/components/music/hero"
import { MusicDetailSkeleton } from "@/components/music/skeletons"
import {
  musicActionBarClass,
  musicDetailCoverClass,
  musicDetailHeaderClass,
} from "@/components/music/shared"
import { formatMusicPlaylist } from "@/lib/musicdex/format"
import { useSettings } from "@/stores/settings"
import { SongList } from "@/components/music/song-list"
import {
  playlistTitle,
  useMusicInvalidation,
  useMusicLibrary,
} from "@/components/music/playlists/shared"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { useDocumentTitle } from "@/hooks/use-document-title"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { useT } from "@/lib/i18n"
import { musicApi } from "@/lib/musicdex/api"
import type { Playlist, Song } from "@/lib/musicdex/types"
import { useAuth } from "@/stores/auth"
import { useHomePath } from "@/stores/home-path"
import { useMusicPlayer } from "@/stores/music-player"

function playlistSnapshot(playlist: Playlist) {
  return JSON.stringify({
    title: playlist.title,
    description: playlist.description ?? "",
    listed: playlist.listed,
    type: playlist.type,
    updated_at: playlist.updated_at,
    content: (playlist.content ?? []).map((song) => song.id),
  })
}

function PlaylistEditor({
  playlist,
  onDone,
}: {
  playlist: Playlist
  onDone: () => void
}) {
  const { t } = useT()
  const [title, setTitle] = useState(playlist.title)
  const [description, setDescription] = useState(playlist.description ?? "")
  const [listed, setListed] = useState(playlist.listed)
  const [songs, setSongs] = useState<Song[]>(playlist.content ?? [])
  const [baseline] = useState(() => playlistSnapshot(playlist))
  const [session] = useState(() => ({
    jwt: useAuth.getState().jwt,
    userId: useAuth.getState().user?.id,
  }))
  const invalidate = useMusicInvalidation()
  const save = useMutation({
    mutationFn: async () => {
      const sameSession = () =>
        !!session.jwt &&
        session.userId !== undefined &&
        useAuth.getState().jwt === session.jwt &&
        useAuth.getState().user?.id === session.userId
      if (!sameSession()) throw new Error(t("musicdex.playlist.sessionChanged"))
      const current = await musicApi.playlist(playlist.id)
      if (!sameSession()) throw new Error(t("musicdex.playlist.sessionChanged"))
      if (playlistSnapshot(current) !== baseline)
        throw new Error(t("musicdex.playlist.changedSinceEdit"))
      if (String(current.owner) !== String(session.userId))
        throw new Error(t("musicdex.playlist.notOwner"))
      const ids = songs.map((song) => song.id)
      await musicApi.writePlaylist({
        id: playlist.id,
        title: title.trim(),
        description,
        listed,
        owner: session.userId!,
        type: playlist.type,
        content: ids,
        updated_at: current.updated_at,
      })
      if (!sameSession()) throw new Error(t("musicdex.playlist.sessionChanged"))
      let saved: Playlist
      try {
        saved = await musicApi.playlist(playlist.id)
      } catch {
        throw new Error(t("musicdex.playlist.saveUnconfirmed"))
      }
      if (!sameSession()) throw new Error(t("musicdex.playlist.sessionChanged"))
      if (
        saved.title !== title.trim() ||
        (saved.description ?? "") !== description ||
        saved.listed !== listed ||
        JSON.stringify((saved.content ?? []).map((song) => song.id)) !==
          JSON.stringify(ids)
      ) {
        throw new Error(t("musicdex.playlist.serverMismatch"))
      }
    },
    onSuccess: async () => {
      await invalidate()
      toast.success(t("musicdex.playlist.playlistSaved"))
      onDone()
    },
  })
  const move = (index: number, direction: number) =>
    setSongs((items) => {
      const next = [...items]
      const target = index + direction
      if (target < 0 || target >= next.length) return items
      ;[next[index], next[target]] = [next[target], next[index]]
      return next
    })
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (title.trim()) save.mutate()
  }
  return (
    <form onSubmit={submit}>
      <fieldset disabled={save.isPending} className="space-y-4">
        <div className="grid max-w-2xl gap-3">
          <label htmlFor="music-edit-title" className="text-sm font-medium">
            {t("views.multiview.presetEditor.name")}
          </label>
          <Input
            id="music-edit-title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
            maxLength={200}
          />
          <label
            htmlFor="music-edit-description"
            className="text-sm font-medium"
          >
            {t("musicdex.library.description")}
          </label>
          <Textarea
            id="music-edit-description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
          <label className="flex items-center gap-2 text-sm">
            <Checkbox checked={listed} onCheckedChange={setListed} />{" "}
            {t("musicdex.playlist.publicPlaylist")}
          </label>
        </div>
        <div className="flex gap-2">
          <Button type="submit" disabled={save.isPending || !title.trim()}>
            {save.isPending
              ? t("videoEdit.songs.save.saving")
              : t("curation.apply")}
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={onDone}
            disabled={save.isPending}
          >
            {t("musicdex.library.cancel")}
          </Button>
        </div>
        {save.isError && (
          <p role="alert" className="text-sm text-destructive">
            {save.error.message || t("musicdex.playlist.saveFailed")}
          </p>
        )}
        <h2 className="text-lg font-semibold">
          {t("musicdex.playlist.songs")}
        </h2>
        {!songs.length ? (
          <p className="text-muted-foreground">
            {t("musicdex.playlist.noSongsEditor")}
          </p>
        ) : (
          <ol className="divide-y rounded-xl border">
            {songs.map((song, i) => (
              <li
                key={`${song.id}-${i}`}
                className="flex items-center gap-2 p-2"
              >
                <span className="w-7 shrink-0 text-center text-sm text-muted-foreground">
                  {i + 1}
                </span>
                <span className="min-w-0 flex-1 truncate">
                  {song.name}{" "}
                  <span className="text-sm text-muted-foreground">
                    {" "}
                    · {song.channel?.english_name || song.channel?.name}
                  </span>
                </span>
                <Button
                  type="button"
                  size="icon-sm"
                  variant="ghost"
                  aria-label={t("musicdex.playlist.moveUp", {
                    name: song.name,
                  })}
                  disabled={i === 0}
                  onClick={() => move(i, -1)}
                >
                  <ArrowUpIcon />
                </Button>
                <Button
                  type="button"
                  size="icon-sm"
                  variant="ghost"
                  aria-label={t("musicdex.playlist.moveDown", {
                    name: song.name,
                  })}
                  disabled={i === songs.length - 1}
                  onClick={() => move(i, 1)}
                >
                  <ArrowDownIcon />
                </Button>
                <Button
                  type="button"
                  size="icon-sm"
                  variant="ghost"
                  aria-label={t("musicdex.playlist.removeSong", {
                    name: song.name,
                  })}
                  onClick={() =>
                    setSongs((items) => items.filter((_, index) => index !== i))
                  }
                >
                  <TrashIcon />
                </Button>
              </li>
            ))}
          </ol>
        )}
      </fieldset>
    </form>
  )
}

export function MusicPlaylistDetail({ radio = false }: { radio?: boolean }) {
  const { t, tc } = useT()
  const { id = "" } = useParams()
  const jwt = useAuth((s) => s.jwt)
  const { user, starred, loggedIn } = useMusicLibrary()
  const [editingId, setEditingId] = useState<string | null>(null)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const navigate = useNavigate()
  const homePath = useHomePath((s) => s.homePath)
  const invalidate = useMusicInvalidation()
  const playSongs = useMusicPlayer((s) => s.playSongs)
  const active = useMusicPlayer((s) => s.source?.id === id && !!s.current)
  const playing = useMusicPlayer((s) => s.source?.id === id && s.playing)
  const english = useSettings((s) => s.useEnglishName)
  const query = useQuery({
    queryKey: [
      "musicdex",
      radio ? "radio" : "playlist",
      id,
      jwt ? (user?.id ?? "pending") : "guest",
    ],
    queryFn: ({ signal }) =>
      radio ? musicApi.radio(id, signal) : musicApi.playlist(id, signal),
    enabled: !!id && (!jwt || !!user),
  })
  useDocumentTitle(
    query.data
      ? playlistTitle(t, query.data)
      : radio
        ? t("musicdex.radio.documentTitle")
        : t("musicdex.playlist.documentTitle")
  )
  const toggleStar = useMutation({
    mutationFn: (star: boolean) => musicApi.starPlaylist(id, star),
    onSuccess: async () => {
      await invalidate()
    },
    onError: () => toast.error(t("musicdex.playlist.starFailed")),
  })
  const remove = useMutation({
    mutationFn: async () => {
      const session = useAuth.getState()
      if (!session.jwt || !user || session.user?.id !== user.id)
        throw new Error("Your session changed")
      const result = await musicApi.deletePlaylist(id)
      if (useAuth.getState().jwt !== session.jwt)
        throw new Error("Your session changed")
      if (typeof result !== "number" || result < 1)
        throw new Error("The playlist was not deleted")
    },
    onSuccess: async () => {
      await invalidate()
      toast.success(t("musicdex.playlist.deleted"))
      setDeleteOpen(false)
      navigate(`${homePath}#playlists`)
    },
    onError: () => toast.error(t("musicdex.playlist.deleteFailed")),
  })
  if (query.isLoading)
    return (
      <div className="container mx-auto space-y-9 max-md:space-y-7">
        <MusicDetailSkeleton radio={radio} />
      </div>
    )
  if (!query.data)
    return (
      <div className="space-y-3">
        <h1 className="text-2xl font-bold">
          {radio
            ? t("musicdex.radio.couldNotLoad")
            : t("musicdex.playlist.couldNotLoad")}
        </h1>
        <p className="text-muted-foreground">
          {t("musicdex.playlist.unavailableOrPrivate")}
        </p>
        <Button variant="outline" onClick={() => void query.refetch()}>
          {t("curation.tryAgain")}
        </Button>
      </div>
    )
  const playlist = query.data
  const formatted = formatMusicPlaylist(t, playlist, english)
  const title = formatted.title
  const songs = playlist.content ?? []
  const owner =
    loggedIn && !radio && String(user?.id) === String(playlist.owner)
  const isStarred = starred.data?.some((p) => p.id === id) ?? false
  const source = { id, title, type: playlist.type }
  const description = formatted.description
  const duration = songs.reduce(
    (sum, song) => sum + Math.max(0, song.end - song.start),
    0
  )
  return (
    <div className="container mx-auto space-y-9 max-md:space-y-7">
      {query.isError && (
        <p role="alert" className="text-sm text-destructive">
          {t("musicdex.playlist.refreshFailed")}{" "}
          <button className="underline" onClick={() => void query.refetch()}>
            {t("curation.tryAgain")}
          </button>
        </p>
      )}
      <header className={musicDetailHeaderClass}>
        <div className={musicDetailCoverClass}>
          <MusicArtwork
            src={formatted.image}
            title={title}
            seed={id}
            radio={radio}
            label={formatted.coverLabel}
            bestOf={formatted.bestOf}
          />
        </div>
        <div className="relative min-w-0">
          <Link
            to={`${homePath}${radio ? "#radio" : "#music"}`}
            className="music-eyebrow"
          >
            MUSICDEX
            <CaretRightIcon className="size-3" />
            {formatted.kind}
          </Link>
          <h1 className="mt-3.5 text-[clamp(30px,3.5vw,52px)] leading-[1.08] font-[760] tracking-[-0.055em] wrap-anywhere max-md:text-[33px]">
            {title}
          </h1>
          {description && (
            <p className="mt-3.75 max-w-150 text-[13px] leading-[1.7] whitespace-pre-wrap text-muted-foreground max-md:text-[12px]">
              {description}
            </p>
          )}
          <div className="mt-4.5 flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground [&>span+span]:before:mr-2 [&>span+span]:before:opacity-60 [&>span+span]:before:content-['·']">
            <span>
              {radio
                ? tc("musicdex.radio.songCount", songs.length)
                : tc("musicdex.channel.songCount", songs.length)}
            </span>
            {!radio && duration > 0 && (
              <span>
                {duration >= 3600
                  ? `${t("musicdex.playlist.durationHours", { hours: Math.floor(duration / 3600) })} `
                  : ""}
                {t("musicdex.playlist.durationMinutes", {
                  minutes: Math.floor(duration / 60) % 60,
                })}
              </span>
            )}
            {owner && (
              <span>
                {playlist.listed
                  ? t("musicdex.playlist.publicPlaylist")
                  : t("musicdex.playlist.onlyYou")}
              </span>
            )}
            {radio && <span>{t("musicdex.radio.moreSongs")}</span>}
          </div>
        </div>
      </header>
      {editingId === id && owner ? (
        <PlaylistEditor
          key={`${id}-${String(user?.id)}`}
          playlist={playlist}
          onDone={() => setEditingId(null)}
        />
      ) : (
        <>
          <div className={musicActionBarClass}>
            <Button
              className="h-11 px-6 shadow-[0_4px_16px_color-mix(in_oklch,var(--primary)_16%,transparent)]"
              disabled={!songs.length}
              onClick={() =>
                active
                  ? useMusicPlayer.getState().toggle()
                  : playSongs(songs, { source, radio })
              }
            >
              {playing ? <PauseIcon /> : <PlayIcon />}
              {playing
                ? t("views.multiview.pause")
                : active
                  ? t("musicdex.common.keepListening")
                  : radio
                    ? t("musicdex.radio.startRadio")
                    : t("musicdex.playlist.playCollection")}
            </Button>
            <Button
              variant="outline"
              disabled={!songs.length}
              onClick={() =>
                playSongs(songs, {
                  index: Math.floor(Math.random() * songs.length),
                  source,
                  radio,
                  shuffle: true,
                })
              }
            >
              <ShuffleIcon /> {t("musicdex.player.shuffle")}
            </Button>
            <AddToQueueButton songs={songs} />
            {loggedIn && !owner && (
              <Button
                variant="outline"
                disabled={
                  starred.isLoading || starred.isError || toggleStar.isPending
                }
                onClick={() => toggleStar.mutate(!isStarred)}
              >
                {isStarred ? (
                  <StarFillIcon className="text-brand" />
                ) : (
                  <StarIcon />
                )}
                {isStarred
                  ? t("musicdex.playlist.saved")
                  : t("musicdex.playlist.saveToLibrary")}
              </Button>
            )}
            {!loggedIn && (
              <Button
                nativeButton={false}
                variant="outline"
                render={<Link to="/login" />}
              >
                <StarIcon /> {t("musicdex.playlist.saveToLibrary")}
              </Button>
            )}
            {owner && (
              <>
                <Button variant="outline" onClick={() => setEditingId(id)}>
                  {t("musicdex.playlist.edit")}
                </Button>
                <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
                  <DialogTrigger render={<Button variant="destructive" />}>
                    {t("views.library.deleteConfirmationOK")}
                  </DialogTrigger>
                  <DialogContent>
                    <DialogHeader>
                      <DialogTitle>
                        {t("musicdex.playlist.deleteTitle")}
                      </DialogTitle>
                      <DialogDescription>
                        {t("musicdex.playlist.deleteDescription", { title })}
                      </DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                      <DialogClose
                        render={
                          <Button
                            variant="outline"
                            disabled={remove.isPending}
                          />
                        }
                      >
                        {t("musicdex.library.cancel")}
                      </DialogClose>
                      <Button
                        variant="destructive"
                        disabled={remove.isPending}
                        onClick={() => remove.mutate()}
                      >
                        {remove.isPending
                          ? t("musicdex.playlist.deleting")
                          : t("musicdex.playlist.deleteConfirm")}
                      </Button>
                    </DialogFooter>
                  </DialogContent>
                </Dialog>
              </>
            )}
          </div>
          {starred.isError && loggedIn && !owner && (
            <p role="alert" className="text-sm text-destructive">
              {t("musicdex.playlist.starStatusFailed")}{" "}
              <button
                className="underline"
                onClick={() => void starred.refetch()}
              >
                {t("curation.tryAgain")}
              </button>
            </p>
          )}
          {songs.length ? (
            <SongList songs={songs} source={source} radio={radio} />
          ) : (
            <p className="rounded-xl border p-6 text-muted-foreground">
              {t("musicdex.playlist.noSongs")}
            </p>
          )}
        </>
      )}
    </div>
  )
}

export function MusicPlaylistPage() {
  return <MusicPlaylistDetail />
}
