import { useId, useState } from "react"
import { Slider } from "@base-ui/react/slider"
import { useQuery } from "@tanstack/react-query"
import { Link } from "react-router"
import { toast } from "sonner"

import {
  ArrowSquareOutIcon,
  CheckIcon,
  MusicNotesFillIcon,
} from "@/components/icons"
import { Button } from "@/components/ui/button"
import { DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"
import { TrackNameInput } from "@/components/video-edit/music/song-fields"
import { reconcileVideoEdits } from "@/lib/curation-cache"
import { useT } from "@/lib/i18n"
import { musicApi } from "@/lib/musicdex/api"
import type { Song } from "@/lib/musicdex/types"
import { canEditSong } from "@/lib/permissions"
import type { User, Video } from "@/lib/types"
import { channelName, videoThumbnail, videoTitle } from "@/lib/video"
import { PLAIN_TEXT_INPUT } from "@/lib/video-edit/field"
import { editPath } from "@/lib/video-edit/routes"
import {
  draftFromSong,
  hasTrack,
  MIN_SONG_SECONDS,
  NO_TRACK,
  quickSongName,
  renamePatch,
  sameContent,
  songPayload,
  trackPatch,
  type SongDraft,
} from "@/lib/video-edit/songs"
import { formatTimecode, parseTimecode } from "@/lib/video-edit/timecode"
import { useSettings } from "@/stores/settings"
import { saveVideoSongs } from "@/stores/song-editor"

interface Props {
  video: Video
  user: User
  saving: boolean
  setSaving: (saving: boolean) => void
  onClose: () => void
}

export default function QuickSongForm(props: Props) {
  const { video, user } = props
  const { t } = useT()
  // The watch response can be cached and lacks ownership and release metadata.
  const songs = useQuery({
    queryKey: ["quick-song", video.id],
    queryFn: ({ signal }) =>
      musicApi.videoSongs(video.channel.id, video.id, signal),
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  })
  if (songs.isPending)
    return (
      <div className="grid h-48 place-items-center">
        <Spinner />
      </div>
    )

  const existing = songs.data?.[0]
  const multiple = (songs.data?.length ?? 0) > 1
  if (songs.isError || multiple || (existing && !canEditSong(user, existing))) {
    return (
      <div className="grid gap-4 p-6">
        <DialogTitle className="pr-8 wrap-anywhere">
          {!multiple && existing ? existing.name : t("videoEdit.tabs.music")}
        </DialogTitle>
        <DialogDescription>
          {songs.isError
            ? t("videoEdit.songs.loadFailed")
            : multiple
              ? t("views.watch.multipleSongs")
              : t("videoEdit.songs.locked")}
        </DialogDescription>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <FullEditorLink video={video} />
          {songs.isError && (
            <Button onClick={() => void songs.refetch()}>
              {t("curation.tryAgain")}
            </Button>
          )}
        </div>
      </div>
    )
  }
  return <SongForm {...props} existing={existing} />
}

function FullEditorLink({ video }: { video: Video }) {
  const { t } = useT()
  return (
    <Link
      to={editPath(video.id, "music")}
      className="inline-flex items-center gap-1.5 rounded-sm text-xs font-medium text-muted-foreground focus-ring-sm hover:text-foreground"
    >
      {t("videoEdit.quick.openEditor")}
      <ArrowSquareOutIcon className="size-4" />
    </Link>
  )
}

function SongForm({
  video,
  existing,
  saving,
  setSaving,
  onClose,
}: Props & { existing?: Song }) {
  const { t } = useT()
  const preferEnglish = useSettings((state) => state.useEnglishName)
  const title = videoTitle(video, preferEnglish)
  const uploader = channelName(video.channel, preferEnglish)
  const duration = video.duration ?? 0
  const nameId = useId()
  const artistId = useId()
  const [song, setSong] = useState<SongDraft>(() =>
    existing
      ? draftFromSong(existing)
      : {
          id: crypto.randomUUID(),
          name:
            video.topic_id?.toLowerCase() === "singing"
              ? ""
              : quickSongName(title),
          original_artist: "",
          start: 0,
          end: duration,
          ...NO_TRACK,
        }
  )
  const [error, setError] = useState("")
  const range = useSongRange(song, duration)
  const draft = { ...song, start: range.start, end: range.end }
  const unchanged = existing && sameContent(draft, draftFromSong(existing))
  const canSave = !saving && !range.error && !!song.name.trim() && !unchanged
  const save = async () => {
    if (!canSave) return
    setSaving(true)
    setError("")
    try {
      const payload = songPayload(draft, video)
      const { results, stopped, songs } = await saveVideoSongs(video, {
        upserts: [payload],
        removals: [],
      })
      const result = results[song.id]
      if (result === "saved") {
        // The write was confirmed even if the follow-up read timed out.
        if (!songs) reconcileVideoEdits({ [video.id]: { songs: [payload] } })
        toast.success(t("videoEdit.saved"))
        onClose()
        return
      }
      if (stopped === "session")
        setError(t("videoEdit.songs.save.stopped.session"))
      else if (stopped === "rateLimited")
        setError(t("videoEdit.songs.save.stopped.rateLimited"))
      else if (result === "refused")
        setError(t("videoEdit.songs.saveResults.refused"))
      else if (result === "unknown")
        setError(t("videoEdit.songs.saveResults.unknown"))
      else setError(t("videoEdit.songs.saveResults.failed"))
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <div className="flex items-center gap-4 bg-linear-to-br from-brand/15 via-brand/5 to-transparent p-5 pr-14 sm:p-6 sm:pr-14">
        <RecordArt src={song.art || videoThumbnail(video).src} />
        <div className="min-w-0">
          <DialogTitle className="text-lg font-semibold">
            {existing ? t("views.watch.editSong") : t("videoEdit.songs.add")}
          </DialogTitle>
          <DialogDescription className="mt-1 line-clamp-2 text-xs wrap-anywhere">
            {title}
          </DialogDescription>
        </div>
      </div>
      <div className="grid min-w-0 gap-4 px-5 pt-1 pb-5 sm:px-6 sm:pb-6">
        <div className="grid min-w-0 gap-1.5">
          <div className="flex items-center justify-between text-xs font-medium">
            <label htmlFor={nameId}>{t("editor.music.trackNameInput")}</label>
            {hasTrack(song) && (
              <button
                type="button"
                disabled={saving}
                className="cursor-pointer text-brand hover:underline"
                title={t("videoEdit.songs.unlinkHint")}
                onClick={() => setSong({ ...song, ...NO_TRACK })}
              >
                {t("videoEdit.songs.unlink")}
              </button>
            )}
          </div>
          <TrackNameInput
            id={nameId}
            value={song.name}
            disabled={saving}
            autoFocus
            className="h-10 rounded-xl"
            popupClassName="w-(--anchor-width)"
            onValueChange={(name) =>
              setSong({ ...song, ...renamePatch(song, name) })
            }
            onPick={(track) =>
              setSong({
                ...song,
                ...trackPatch({ ...song, endSource: "user" }, track),
              })
            }
          />
        </div>
        <div className="grid min-w-0 gap-1.5">
          <div className="flex items-center justify-between gap-2 text-xs font-medium">
            <label className="shrink-0" htmlFor={artistId}>
              {t("editor.music.originalArtistInput")}
            </label>
            {!song.original_artist &&
              video.topic_id?.toLowerCase() === "original_song" && (
                <button
                  type="button"
                  disabled={saving}
                  className="cursor-pointer truncate text-brand hover:underline"
                  onClick={() =>
                    setSong({
                      ...song,
                      original_artist: uploader,
                    })
                  }
                >
                  + {uploader}
                </button>
              )}
          </div>
          <Input
            {...PLAIN_TEXT_INPUT}
            id={artistId}
            value={song.original_artist}
            disabled={saving}
            placeholder={t("videoEdit.songs.artistPlaceholder")}
            className="h-10 rounded-xl"
            onChange={(event) =>
              setSong({ ...song, original_artist: event.target.value })
            }
          />
        </div>
        <SongRange duration={duration} saving={saving} range={range} />
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <div className="flex flex-wrap items-center justify-between gap-2">
          {!saving && <FullEditorLink video={video} />}
          <Button
            className="ml-auto min-w-28"
            disabled={!canSave}
            onClick={() => void save()}
          >
            {saving ? <Spinner /> : <CheckIcon />}
            {saving
              ? t("videoEdit.songs.save.saving")
              : existing
                ? t("videoEdit.keys.save")
                : t("videoEdit.songs.add")}
          </Button>
        </div>
      </div>
    </>
  )
}

function RecordArt({ src }: { src: string }) {
  return (
    <div className="relative w-22 shrink-0" aria-hidden="true">
      <span className="absolute inset-y-0 right-0 grid aspect-square place-items-center rounded-full bg-[repeating-radial-gradient(#161820_0_2px,#30313b_3px)] shadow-md ring-1 ring-white/10">
        <span className="size-6 rounded-full border-9 border-primary bg-black" />
      </span>
      <div className="relative grid size-15 place-items-center overflow-hidden rounded-lg bg-primary text-primary-foreground shadow-lg ring-1 ring-foreground/10">
        <MusicNotesFillIcon className="size-7" />
        <img
          key={src}
          src={src}
          referrerPolicy="no-referrer"
          alt=""
          className="absolute size-full object-cover"
          onError={(event) => (event.currentTarget.hidden = true)}
        />
      </div>
    </div>
  )
}

function useSongRange(song: SongDraft, duration: number) {
  const { t } = useT()
  const [startText, setStart] = useState(formatTimecode(song.start))
  const [endText, setEnd] = useState(formatTimecode(song.end))
  const start = parseTimecode(startText)
  const end = parseTimecode(endText)
  let error = ""
  if (start === null || end === null) error = t("videoEdit.time.notATime")
  else if (end > duration) error = t("videoEdit.songs.issues.pastEnd")
  else if (end <= start) error = t("videoEdit.songs.issues.order")
  else if (end - start < MIN_SONG_SECONDS)
    error = t("videoEdit.songs.issues.short")
  const setRange = ([from, to]: number[]) => {
    setStart(formatTimecode(from))
    setEnd(formatTimecode(to))
  }

  return {
    start: start ?? song.start,
    end: end ?? song.end,
    fields: [
      {
        label: t("editor.music.startInput"),
        value: startText,
        update: setStart,
      },
      { label: t("videoEdit.songs.endLabel"), value: endText, update: setEnd },
    ],
    error,
    setRange,
  }
}

function SongRange({
  range,
  duration,
  saving,
}: {
  range: ReturnType<typeof useSongRange>
  duration: number
  saving: boolean
}) {
  const { t } = useT()
  const { start, end, fields, error: rangeError, setRange } = range

  return (
    <div className="rounded-2xl bg-muted/70 px-3.5 py-3">
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        {fields.map(({ label, value, update }) => (
          <label
            key={label}
            className="flex items-center gap-2 text-xs font-medium text-muted-foreground"
          >
            {label}
            <Input
              {...PLAIN_TEXT_INPUT}
              inputMode="decimal"
              className="h-8 w-16 rounded-lg bg-popover px-1 text-center text-foreground tabular-nums"
              value={value}
              onChange={(event) => update(event.target.value)}
              onFocus={(event) => event.target.select()}
              onBlur={() => {
                if (!rangeError) setRange([start, end])
              }}
              disabled={saving}
              aria-invalid={!!rangeError}
            />
          </label>
        ))}
      </div>
      <Slider.Root
        value={rangeError ? [0, duration] : [start, end]}
        max={duration}
        disabled={saving}
        minStepsBetweenValues={MIN_SONG_SECONDS}
        thumbCollisionBehavior="none"
        onValueChange={setRange}
        className="mx-2 mt-1"
      >
        <Slider.Control className="flex h-9 cursor-pointer touch-none items-center select-none">
          <Slider.Track className="h-1.5 w-full rounded-full bg-foreground/15">
            <Slider.Indicator className="rounded-full bg-primary" />
            {fields.map(({ label }, index) => (
              <Slider.Thumb
                key={label}
                index={index}
                getAriaLabel={() => label}
                getAriaValueText={(_, value) => formatTimecode(value)}
                className="size-4 cursor-grab rounded-full border-[3px] border-primary bg-white shadow-sm outline-none focus-visible:ring-4 focus-visible:ring-brand/25 active:cursor-grabbing pointer-coarse:size-5"
              />
            ))}
          </Slider.Track>
        </Slider.Control>
      </Slider.Root>
      <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
        <span className="tabular-nums">
          {rangeError
            ? ""
            : t("videoEdit.songs.lengthLabel") +
              " · " +
              formatTimecode(end - start)}
        </span>
        <button
          type="button"
          className="cursor-pointer font-medium text-brand hover:underline disabled:cursor-default disabled:text-muted-foreground disabled:no-underline"
          onClick={() => setRange([0, duration])}
          disabled={saving || (!rangeError && start === 0 && end === duration)}
        >
          {t("views.watch.fullVideo")}
        </button>
      </div>
      {rangeError && (
        <p role="alert" className="mt-1 text-xs text-destructive">
          {rangeError}
        </p>
      )}
    </div>
  )
}
