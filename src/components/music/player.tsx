import { useEffect, useRef, useState } from "react"
import { Link } from "react-router"
import { cn } from "cn"
import { useQuery } from "@tanstack/react-query"
import { AnimatePresence, domMax, LazyMotion, MotionConfig } from "motion/react"
import * as m from "motion/react-m"
import {
  ArrowCounterClockwiseIcon,
  ArrowClockwiseIcon,
  CaretDownIcon,
  CaretUpIcon,
  PlayIcon,
  XIcon,
  MusicNotesFillIcon,
  PlaylistIcon,
  HeartIcon,
  HeartFillIcon,
  ThumbsUpIcon,
} from "@/components/icons"
import { LogoPattern } from "@/components/common/logo"
import { MusicArtwork } from "@/components/music/artwork"
import {
  PLAYER_BAR_CLASS,
  PLAYER_BAR_SURFACE_CLASS,
} from "@/components/music/player/bar-styles"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { useSettings } from "@/stores/settings"
import { Button } from "@/components/ui/button"
import { useLatched } from "@/hooks/use-latched"
import { useSongLike } from "@/hooks/use-song-like"
import { musicApi } from "@/lib/musicdex/api"
import { getT, useT } from "@/lib/i18n"
import {
  FullscreenIcon,
  NextIcon,
  PauseIcon,
  PreviousIcon,
  ShuffleIcon,
} from "@/components/music/player/icons"
import { VolumeControl } from "@/components/music/player/volume"
import { canAutoSkip, useMusicPlayer, type Track } from "@/stores/music-player"
import {
  loadYouTube,
  type YTEvent,
  type YTPlayer,
} from "@/lib/player/youtube-api"
import { formatDuration } from "@/lib/time"
import { extensionDetected, likeOnYoutube } from "@/lib/tlclient/relay"
import { useAuth } from "@/stores/auth"

let trackedPlaybackId = -1
const time = (seconds: number) => formatDuration(Math.max(0, seconds) * 1000)

/** Whole videos name no start, so that live streams open at the live edge. */
const loadOptions = (track: Track) =>
  track.watchPath
    ? { videoId: track.video_id }
    : {
        videoId: track.video_id,
        startSeconds: Math.max(0, track.start || 0),
        ...(track.end > track.start ? { endSeconds: track.end } : {}),
      }

/** Shared by every part of the player so they travel as one surface. */
const PLAYER_TRANSITION = { type: "spring", duration: 0.45, bounce: 0 } as const
/** How long a song that cannot play stays on screen before the next one starts. */
const AUTO_SKIP_DELAY_MS = 2500
/** Failures in a row before giving up, since the songs are then rarely the cause. */
const MAX_FAILED_SONGS = 5

type PlaybackError = {
  message: string
  /** The playback this is about. Unset when the player itself failed to load. */
  playbackId?: number
  /** Set for failures of one song, which the next song would not repeat. */
  autoSkip?: boolean
}

export function MusicPlayer() {
  const hasMusic = useMusicPlayer((s) => !!s.current)
  // The first bar takes the place of the loading one, which is already there.
  const slideIn = useLatched(!hasMusic)
  // This module is already a lazy chunk, so loading domMax here keeps Motion out
  // of the main bundle without leaving the bar hidden behind a second request.
  return (
    <LazyMotion features={domMax} strict>
      <MotionConfig reducedMotion="user" transition={PLAYER_TRANSITION}>
        <AnimatePresence>
          {hasMusic && <MusicPlayerBar key="player" slideIn={slideIn} />}
        </AnimatePresence>
      </MotionConfig>
    </LazyMotion>
  )
}

function MusicPlayerBar({ slideIn }: { slideIn: boolean }) {
  const current = useMusicPlayer((s) => s.current)
  const playing = useMusicPlayer((s) => s.playing)
  const playbackId = useMusicPlayer((s) => s.playbackId)
  const volume = useMusicPlayer((s) => s.volume)
  const expanded = useMusicPlayer((s) => s.expanded)
  const queue = useMusicPlayer((s) => s.queue)
  const queueLength = useMusicPlayer((s) => s.queue.length - s.queuedCount)
  const radio = useMusicPlayer((s) => s.radio)
  const source = useMusicPlayer((s) => s.source)
  const shuffle = useMusicPlayer((s) => s.shuffle)
  const repeat = useMusicPlayer((s) => s.repeat)
  const english = useSettings((s) => s.useEnglishName)
  const { t, tc } = useT()
  const host = useRef<HTMLDivElement>(null)
  const overlay = useRef<HTMLDivElement>(null)
  const expandButton = useRef<HTMLButtonElement>(null)
  const player = useRef<YTPlayer | null>(null)
  const loadedId = useRef(-1)
  const finishedId = useRef(-1)
  const ready = useRef(false)
  const switching = useRef(false)
  const failedSongs = useRef(0)
  const [position, setPosition] = useState(0)
  const [duration, setDuration] = useState(0)
  const [error, setError] = useState<PlaybackError | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [radioError, setRadioError] = useState<{
    source: NonNullable<typeof source>
    message: string
  } | null>(null)
  const [radioRetry, setRadioRetry] = useState(0)
  // Closing clears the store, but the last song stays visible as the bar leaves.
  const [shown, setShown] = useState(current)
  if (current && current !== shown) setShown(current)
  // A failure stops mattering once another playback starts, which also cancels
  // a pending skip.
  const failure =
    error && (error.playbackId ?? playbackId) === playbackId ? error : null
  const hasNextSong = useMusicPlayer(canAutoSkip)
  const skipping = !!failure?.autoSkip && hasNextSong

  useEffect(() => {
    if (!skipping) return
    const timer = window.setTimeout(
      () => useMusicPlayer.getState().next(),
      AUTO_SKIP_DELAY_MS
    )
    return () => window.clearTimeout(timer)
  }, [skipping])

  useEffect(() => {
    if (!current || !host.current) return
    let disposed = false
    const mount = document.createElement("div")
    host.current.appendChild(mount)
    loadYouTube()
      .then((yt) => {
        if (disposed) return
        player.current = new yt.Player(mount, {
          width: "100%",
          height: "100%",
          playerVars: {
            playsinline: 1,
            rel: 0,
            origin: window.location.origin,
          },
          events: {
            onReady: (event: YTEvent) => {
              if (disposed) return
              player.current = event.target
              ready.current = true
              event.target.getIframe().title = getT().t(
                "musicdex.player.videoFrame"
              )
              const state = useMusicPlayer.getState()
              if (!state.current) return
              loadedId.current = state.playbackId
              event.target.setVolume(state.volume)
              switching.current = true
              event.target.loadVideoById(loadOptions(state.current))
              if (!state.playing) event.target.pauseVideo()
            },
            onStateChange: (event: YTEvent) => {
              if (disposed) return
              const state = useMusicPlayer.getState()
              if (
                !state.current ||
                loadedId.current !== state.playbackId ||
                event.target.getVideoData()?.video_id !== state.current.video_id
              )
                return
              if (
                event.data === 0 &&
                !switching.current &&
                finishedId.current !== state.playbackId
              ) {
                finishedId.current = state.playbackId
                state.next(true)
              } else if (event.data === 1) {
                const start = Math.max(0, state.current.start || 0)
                const now = event.target.getCurrentTime()
                // YouTube may seek to a keyframe shortly before the requested start.
                if (
                  switching.current &&
                  (now < start - 10 ||
                    (state.current.end > start && now >= state.current.end))
                )
                  return
                failedSongs.current = 0
                setError(null)
                const shouldRecord = state.playing || !switching.current
                if (switching.current && !state.playing)
                  event.target.pauseVideo()
                else if (!state.playing) state.setPlaying(true)
                switching.current = false
                if (shouldRecord && trackedPlaybackId !== state.playbackId) {
                  trackedPlaybackId = state.playbackId
                  if (!state.current.watchPath)
                    void musicApi.trackSong(state.current.id).catch(() => {})
                }
              } else if (
                event.data === 2 &&
                state.playing &&
                !switching.current
              )
                state.setPlaying(false)
            },
            onError: (event: YTEvent) => {
              const state = useMusicPlayer.getState()
              const videoId = event.target.getVideoData()?.video_id
              if (
                disposed ||
                !state.current ||
                loadedId.current !== state.playbackId ||
                (videoId && videoId !== state.current.video_id)
              )
                return
              switching.current = false
              failedSongs.current += 1
              const givingUp = failedSongs.current >= MAX_FAILED_SONGS
              setError({
                message: givingUp
                  ? getT().t("musicdex.player.tooManyFailures")
                  : getT().t("musicdex.player.cannotPlay"),
                playbackId: state.playbackId,
                autoSkip: !givingUp,
              })
              state.pause()
            },
            onAutoplayBlocked: (event: YTEvent) => {
              const state = useMusicPlayer.getState()
              const videoId = event.target.getVideoData()?.video_id
              if (
                disposed ||
                !state.current ||
                loadedId.current !== state.playbackId ||
                (videoId && videoId !== state.current.video_id)
              )
                return
              switching.current = false
              // The next song would be blocked too, so this one waits for the user.
              setError({
                message: getT().t("musicdex.player.autoplayBlocked"),
                playbackId: state.playbackId,
              })
              state.pause()
            },
          },
        })
      })
      .catch(() => {
        if (!disposed)
          setError({ message: getT().t("musicdex.player.youtubeLoadFailed") })
      })
    return () => {
      disposed = true
      player.current?.destroy()
      player.current = null
      ready.current = false
      loadedId.current = -1
      mount.remove()
    }
    // The iframe is kept alive between songs and while expanding the player.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [!!current, attempt])

  useEffect(() => {
    const p = player.current
    if (
      !p ||
      !ready.current ||
      !current ||
      loadedId.current === playbackId ||
      !p.loadVideoById
    )
      return
    loadedId.current = playbackId
    finishedId.current = -1
    switching.current = true
    p.loadVideoById(loadOptions(current))
  }, [current, playbackId])
  useEffect(() => {
    if (ready.current && player.current?.playVideo) {
      if (playing) player.current.playVideo()
      else player.current.pauseVideo()
    }
  }, [playing])
  useEffect(() => {
    if (ready.current) player.current?.setVolume?.(volume)
  }, [volume])
  useEffect(() => {
    if (!radio || !source || queueLength >= 5 || radioError?.source === source)
      return
    const sourceId = source.id
    const controller = new AbortController()
    void musicApi
      .radio(sourceId, controller.signal)
      .then((result) => {
        const state = useMusicPlayer.getState()
        if (
          controller.signal.aborted ||
          !state.radio ||
          state.source !== source
        )
          return
        const existing = new Set([
          state.current?.id,
          ...state.queue.map((song) => song.id),
          ...state.history.map((song) => song.id),
        ])
        const songs = (result.content ?? []).filter((song) => {
          if (existing.has(song.id)) return false
          existing.add(song.id)
          return true
        })
        if (!songs.length) {
          setRadioError({
            source,
            message: getT().t("musicdex.player.radioEmpty"),
          })
          return
        }
        state.appendRadioSongs(songs)
        if (!state.playing && finishedId.current === state.playbackId)
          state.next()
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setRadioError({
            source,
            message: getT().t("musicdex.player.radioFailed"),
          })
      })
    return () => controller.abort()
  }, [radio, source, queueLength, playbackId, radioError, radioRetry])
  useEffect(() => {
    if (!current) return
    const timer = window.setInterval(() => {
      const p = player.current
      if (
        !ready.current ||
        switching.current ||
        loadedId.current !== playbackId ||
        useMusicPlayer.getState().playbackId !== playbackId ||
        !p?.getCurrentTime
      )
        return
      const now = p.getCurrentTime() || 0
      const start = Math.max(0, current.start || 0)
      const end = current.end > start ? current.end : p.getDuration() || 0
      setPosition(Math.max(0, now - start))
      setDuration(Math.max(0, end - start))
      // A live stream is always at its end, so whole videos wait for YouTube.
      if (
        playing &&
        !current.watchPath &&
        end > start &&
        now >= end - 0.1 &&
        finishedId.current !== playbackId
      ) {
        finishedId.current = playbackId
        useMusicPlayer.getState().next(true)
      }
    }, 250)
    return () => window.clearInterval(timer)
  }, [current, playbackId, playing])
  useEffect(() => {
    if (!current || !("mediaSession" in navigator)) return
    if (typeof MediaMetadata !== "undefined")
      navigator.mediaSession.metadata = new MediaMetadata({
        title: current.name,
        artist: current.channel?.name,
        artwork: current.art ? [{ src: current.art }] : [],
      })
    const handlers = {
      play: () => {
        const state = useMusicPlayer.getState()
        if (finishedId.current === state.playbackId) state.restart()
        else state.play()
      },
      pause: () => useMusicPlayer.getState().pause(),
      previoustrack: () => useMusicPlayer.getState().previous(),
      nexttrack: () => useMusicPlayer.getState().next(),
    }
    for (const [action, handler] of Object.entries(handlers)) {
      try {
        navigator.mediaSession.setActionHandler(
          action as MediaSessionAction,
          handler
        )
      } catch {
        /* Browser does not support this action. */
      }
    }
    return () => {
      for (const action of Object.keys(handlers)) {
        try {
          navigator.mediaSession.setActionHandler(
            action as MediaSessionAction,
            null
          )
        } catch {
          /* Unsupported action. */
        }
      }
    }
  }, [current])
  useEffect(() => {
    if (!expanded || !overlay.current) return
    const dialog = overlay.current
    const previousFocus =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null
    const oldOverflow = document.body.style.overflow
    document.body.style.overflow = "hidden"
    const focusable = () =>
      Array.from(
        dialog.querySelectorAll<HTMLElement>(
          'button:not([disabled]), input:not([disabled]), summary, iframe, [tabindex]:not([tabindex="-1"])'
        )
      ).filter((element) => element.getClientRects().length > 0)
    expandButton.current?.focus()
    const keydown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault()
        if (document.fullscreenElement)
          void document.exitFullscreen().catch(() => {})
        useMusicPlayer.getState().setExpanded(false)
      } else if (event.key === "Tab") {
        const items = focusable()
        if (!items.length) {
          event.preventDefault()
          dialog.focus()
          return
        }
        const index = items.indexOf(document.activeElement as HTMLElement)
        if (event.shiftKey && index <= 0) {
          event.preventDefault()
          items[items.length - 1].focus()
        } else if (
          !event.shiftKey &&
          (index < 0 || index === items.length - 1)
        ) {
          event.preventDefault()
          items[0].focus()
        }
      }
    }
    const focusin = (event: FocusEvent) => {
      if (!dialog.contains(event.target as Node))
        (focusable()[0] ?? dialog).focus()
    }
    document.addEventListener("keydown", keydown)
    document.addEventListener("focusin", focusin)
    return () => {
      document.removeEventListener("keydown", keydown)
      document.removeEventListener("focusin", focusin)
      document.body.style.overflow = oldOverflow
      if (document.fullscreenElement === dialog)
        void document.exitFullscreen().catch(() => {})
      if (previousFocus?.isConnected)
        previousFocus.focus({ preventScroll: true })
    }
  }, [expanded])
  if (!shown) return null
  const actions = useMusicPlayer.getState()
  const artist = (english && shown.channel?.english_name) || shown.channel?.name
  const artwork =
    shown.art || `https://i.ytimg.com/vi/${shown.video_id}/hqdefault.jpg`
  const repeatMode =
    repeat === "one"
      ? t("musicdex.player.repeatOne")
      : repeat === "all"
        ? t("musicdex.player.repeatAll")
        : t("musicdex.player.repeatNone")
  const repeatLabel = t("musicdex.player.repeatLabel", { mode: repeatMode })
  // layoutDependency keeps the seek timer's re-renders from measuring layout.
  return (
    <m.div
      ref={overlay}
      layoutRoot
      initial={slideIn && { y: "100%", opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      exit={{ y: "100%", opacity: 0 }}
      role={expanded ? "dialog" : "region"}
      aria-modal={expanded ? true : undefined}
      aria-label={
        expanded
          ? t("musicdex.player.musicPlayer")
          : t("musicdex.songList.nowPlaying")
      }
      tabIndex={expanded ? -1 : undefined}
      className={cn(
        "fixed inset-x-0 isolate z-50",
        expanded ? "music-player-expanded inset-y-0" : PLAYER_BAR_CLASS
      )}
    >
      <m.div
        layout
        layoutDependency={expanded}
        aria-hidden="true"
        className={cn(
          "absolute inset-0 -z-1 transition-[background-color] duration-300 ease-[ease] motion-reduce:transition-none",
          expanded ? "bg-background" : PLAYER_BAR_SURFACE_CLASS
        )}
      />
      {expanded && (
        <m.img
          src={artwork}
          alt=""
          aria-hidden="true"
          initial={{ opacity: 0 }}
          animate={{ opacity: 0.12 }}
          className="pointer-events-none absolute -z-1 h-full w-full object-cover blur-[90px]"
        />
      )}
      {expanded && (
        <m.div
          aria-hidden="true"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="pointer-events-none absolute inset-0 -z-1"
        >
          <LogoPattern className="size-full mask-[radial-gradient(closest-side,transparent_80%,black_130%)] opacity-12 dark:opacity-10" />
        </m.div>
      )}
      <div
        className={cn(
          expanded
            ? "relative mx-auto grid h-full max-w-[1600px] grid-cols-[minmax(0,1fr)_300px] grid-rows-[3fr_minmax(0,auto)_3fr_auto_auto_auto_7fr] gap-[18px_40px] px-12 pt-18 pb-5.5 [grid-template-areas:'._queue'_'video_queue'_'._queue'_'track_queue'_'transport_queue'_'seek_queue'_'._queue'] max-[1101px]:grid-cols-[minmax(0,1fr)_260px] max-[1101px]:gap-[18px_24px] max-[1101px]:px-7 max-md:grid-cols-[minmax(0,1fr)] max-md:grid-rows-[auto_auto_auto_auto_minmax(180px,1fr)] max-md:gap-4.5 max-md:overflow-y-auto max-md:px-5 max-md:pt-20 max-md:pb-6 max-md:[grid-template-areas:'video'_'track'_'transport'_'seek'_'queue']"
            : "grid h-full w-full grid-cols-[minmax(180px,1fr)_minmax(260px,1.15fr)_minmax(180px,1fr)] grid-rows-[42px_18px] items-center gap-x-6 px-6 py-2 [grid-template-areas:'track_transport_tools'_'track_seek_tools'] max-md:grid-cols-[minmax(0,1fr)_auto_auto] max-md:grid-rows-[minmax(0,1fr)] max-md:gap-0.5 max-md:px-2.5 max-md:py-2.25 max-md:[grid-template-areas:'track_transport_tools']"
        )}
      >
        <div
          className={cn(
            "min-w-0 [grid-area:video]",
            expanded
              ? "flex items-center justify-center max-md:min-h-50"
              : "absolute right-6 bottom-24 h-50 w-89 max-md:right-3 max-md:bottom-[calc(8rem+var(--safe-bottom)+16px)] max-md:h-50 max-md:w-50"
          )}
        >
          <m.div
            ref={host}
            layout
            layoutDependency={expanded}
            style={{ borderRadius: 12 }}
            className={cn(
              "w-full overflow-hidden bg-black [&_iframe]:h-full [&_iframe]:w-full",
              expanded
                ? "aspect-video h-auto max-h-full min-h-50 shadow-[0_20px_50px_#0004]"
                : "h-full border border-border shadow-[0_12px_36px_#0005]"
            )}
          />
        </div>
        <div
          className={cn(
            "music-player-track min-w-0 [grid-area:track]",
            "flex items-center gap-3",
            !expanded && "max-md:gap-2.25"
          )}
        >
          {!expanded && (
            <m.div
              key={shown.id}
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              className="music-player-thumb size-12 shrink-0 max-md:size-10.5"
            >
              <MusicArtwork src={artwork} seed={shown.id} />
            </m.div>
          )}
          <m.div
            layout="position"
            layoutDependency={expanded}
            className={cn("min-w-0", expanded && "flex-1")}
          >
            <m.div
              key={shown.id}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
            >
              <div
                className={cn(
                  "overflow-hidden font-[620] text-ellipsis whitespace-nowrap",
                  expanded
                    ? "text-[clamp(20px,2vw,28px)] tracking-[-0.035em]"
                    : "text-[13px] tracking-[-0.015em] max-md:text-[12px]"
                )}
              >
                {shown.watchPath ? (
                  <Link
                    to={shown.watchPath}
                    title={shown.name}
                    onClick={() => actions.setExpanded(false)}
                    className="hover:text-brand"
                  >
                    {shown.name}
                  </Link>
                ) : (
                  shown.name
                )}
              </div>
              <Link
                to={`/channel/${encodeURIComponent(shown.channel_id)}${shown.watchPath ? "" : "/music"}`}
                onClick={() => actions.setExpanded(false)}
                className={cn(
                  "mt-1 block max-w-full overflow-hidden text-ellipsis whitespace-nowrap text-muted-foreground hover:text-brand",
                  expanded ? "text-[13px]" : "text-[11px] max-md:text-[10px]"
                )}
              >
                {artist || t("musicdex.player.unknownArtist")}
              </Link>
            </m.div>
            {expanded && source && (
              <p className="mt-1 truncate text-xs text-muted-foreground">
                {t("musicdex.player.from", { title: source.title })}
              </p>
            )}
            {failure && (
              <div role="alert" className="text-xs text-destructive">
                {skipping && <SkipCountdown />}
                {skipping
                  ? t("musicdex.player.skipping")
                  : failure.message}{" "}
                <button
                  className="underline"
                  onClick={() => {
                    failedSongs.current = 0
                    setError(null)
                    setAttempt((value) => value + 1)
                    useMusicPlayer.getState().play()
                  }}
                >
                  {t("views.watch.chat.retryBtn")}
                </button>{" "}
                <button
                  className="underline"
                  onClick={() => useMusicPlayer.getState().next()}
                >
                  {t("musicdex.player.skip")}
                </button>
              </div>
            )}
            {radioError && radioError.source === source && (
              <div role="status" className="text-xs text-destructive">
                {radioError.message}{" "}
                <button
                  className="underline"
                  onClick={() => {
                    setRadioError(null)
                    setRadioRetry((value) => value + 1)
                  }}
                >
                  {t("musicdex.player.retryRadio")}
                </button>
              </div>
            )}
          </m.div>
          <m.div
            layout="position"
            layoutDependency={expanded}
            className="flex shrink-0 items-center"
          >
            {!shown.watchPath && <SongLikeButton key={shown.id} song={shown} />}
            {extensionDetected() && (
              <Button
                className={expanded ? undefined : "max-md:hidden"}
                variant="ghost"
                size="icon-sm"
                aria-label={t("views.watch.likeOnYoutube")}
                title={t("views.watch.likeOnYoutube")}
                onClick={() => {
                  if (ready.current)
                    likeOnYoutube(player.current?.getIframe(), shown.video_id)
                }}
              >
                <ThumbsUpIcon />
              </Button>
            )}
          </m.div>
          {playing && (
            <span
              className="music-equalizer ml-3 hidden shrink-0 lg:inline-flex"
              aria-hidden="true"
            >
              <i />
              <i />
              <i />
            </span>
          )}
        </div>
        <m.div
          layout
          layoutDependency={expanded}
          className={cn(
            "flex items-center justify-center justify-self-center [grid-area:transport]",
            expanded ? "gap-5" : "gap-2.25 max-md:gap-0"
          )}
        >
          <Button
            className={cn(
              !expanded && "max-md:hidden",
              shuffle && "text-brand"
            )}
            variant="ghost"
            size="icon-sm"
            aria-label={t("musicdex.player.shuffle")}
            title={t("musicdex.player.shuffle")}
            aria-pressed={shuffle}
            onClick={actions.toggleShuffle}
          >
            <ShuffleIcon />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={t("videoEdit.keys.previous")}
            title={t("videoEdit.keys.previous")}
            className={expanded ? undefined : "max-md:hidden"}
            onClick={actions.previous}
          >
            <PreviousIcon />
          </Button>
          <Button
            className={cn(
              "shadow-[0_3px_12px_color-mix(in_oklch,var(--primary)_20%,transparent)]",
              expanded ? "size-11.5" : "size-9 max-md:size-8.5"
            )}
            size="icon-lg"
            aria-label={
              playing ? t("views.multiview.pause") : t("views.multiview.play")
            }
            onClick={() => {
              if (!playing && finishedId.current === playbackId)
                actions.restart()
              else actions.toggle()
            }}
          >
            {playing ? <PauseIcon /> : <PlayIcon />}
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={t("videoEdit.keys.next")}
            title={t("videoEdit.keys.next")}
            className={expanded ? undefined : "max-md:w-7"}
            onClick={() => actions.next()}
          >
            <NextIcon />
          </Button>
          <Button
            className={cn(
              !expanded && "max-md:hidden",
              repeat !== "none" && "text-brand"
            )}
            variant="ghost"
            size="icon-sm"
            aria-label={repeatLabel}
            title={repeatLabel}
            onClick={actions.toggleRepeat}
          >
            {repeat === "one" ? (
              <ArrowCounterClockwiseIcon />
            ) : (
              <ArrowClockwiseIcon />
            )}
            {repeat === "one" && <span className="text-[9px]">1</span>}
          </Button>
        </m.div>
        <m.div
          layout="position"
          layoutDependency={expanded}
          className={cn(
            "flex w-full items-center justify-center gap-2.5 text-muted-foreground tabular-nums [grid-area:seek]",
            expanded
              ? "text-[10px]"
              : "text-[9px] max-md:absolute max-md:-top-px max-md:left-0 max-md:h-1 max-md:gap-0"
          )}
        >
          <span
            className={cn("min-w-7 shrink-0", !expanded && "max-md:hidden")}
          >
            {time(position)}
          </span>
          <input
            aria-label={t("musicdex.player.seek")}
            type="range"
            className="h-3 w-full min-w-0 cursor-pointer accent-primary"
            min={0}
            max={duration || 1}
            step={1}
            value={Math.min(position, duration || 1)}
            onChange={(event) => {
              const value = Number(event.target.value)
              setPosition(value)
              player.current?.seekTo(
                Math.max(0, shown.start || 0) + value,
                true
              )
            }}
          />
          <span
            className={cn(
              "min-w-7 shrink-0 text-right",
              !expanded && "max-md:hidden"
            )}
          >
            {time(duration)}
          </span>
        </m.div>
        <m.div
          layout="position"
          layoutDependency={expanded}
          className={cn(
            "flex items-center justify-end gap-0.75 justify-self-end [grid-area:tools]",
            expanded &&
              "absolute top-5 right-5 max-md:fixed max-md:top-4 max-md:right-3"
          )}
        >
          <VolumeControl
            className={cn(
              "mr-3.5",
              !expanded && "max-[1101px]:hidden",
              expanded && "max-md:mr-0.75 max-md:gap-0.5"
            )}
          />
          {!expanded && (
            <Popover>
              <PopoverTrigger
                aria-label={
                  shown.watchPath
                    ? tc("playlists.upNextCount", queue.length)
                    : tc("musicdex.player.upNextCount", queue.length)
                }
                title={t("musicdex.player.upNext")}
                render={
                  <Button
                    className="max-md:hidden"
                    variant="ghost"
                    size="icon-sm"
                  />
                }
              >
                <PlaylistIcon />
              </PopoverTrigger>
              <PopoverContent
                side="top"
                align="end"
                className="w-[min(360px,calc(100vw-2rem))] p-0"
              >
                <MusicQueue />
              </PopoverContent>
            </Popover>
          )}
          {expanded && (
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={t("musicdex.player.enterFullscreen")}
              title={t("musicdex.player.enterFullscreen")}
              onClick={() => {
                if (overlay.current?.requestFullscreen)
                  void overlay.current.requestFullscreen().catch(() => {})
              }}
            >
              <FullscreenIcon />
            </Button>
          )}
          <Button
            ref={expandButton}
            variant="ghost"
            size="icon-sm"
            aria-label={
              expanded
                ? t("musicdex.player.collapsePlayer")
                : t("musicdex.player.expandPlayer")
            }
            title={
              expanded
                ? t("musicdex.player.backToBrowsing")
                : t("musicdex.player.openListeningView")
            }
            onClick={() => actions.setExpanded(!expanded)}
          >
            {expanded ? <CaretDownIcon /> : <CaretUpIcon />}
          </Button>
          <Button
            className="text-muted-foreground hover:text-muted-foreground"
            variant="ghost"
            size="icon-sm"
            aria-label={t("musicdex.player.closePlayer")}
            title={t("musicdex.player.closePlayer")}
            onClick={actions.close}
          >
            <XIcon />
          </Button>
        </m.div>
        {expanded && (
          <m.aside
            initial={{ opacity: 0, x: 24 }}
            animate={{ opacity: 1, x: 0 }}
            className="min-h-0 overflow-hidden border-l border-border pl-7 [grid-area:queue] max-[1101px]:pl-4.5 max-md:overflow-visible max-md:border-t max-md:border-l-0 max-md:p-0 max-md:pt-5"
          >
            <MusicQueue docked />
          </m.aside>
        )}
      </div>
      {expanded && (
        <m.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          className="music-listening-heading pointer-events-none absolute top-6 left-12 flex items-center gap-9 max-[1101px]:left-7 max-md:top-5.75 max-md:left-5"
        >
          <span className="inline-flex items-center gap-2 text-[18px] font-[750] tracking-tighter max-[1101px]:text-[16px] max-md:mb-3.75">
            {shown.watchPath ? (
              <>
                <PlaylistIcon className="size-4 text-brand" />
                {t("component.mainNav.playlist")}
              </>
            ) : (
              <>
                <MusicNotesFillIcon className="size-4 text-brand" />
                musicdex.
              </>
            )}
          </span>
          <p className="music-eyebrow">
            {radio
              ? t("musicdex.player.onAirRadio")
              : t("musicdex.player.nowPlayingEyebrow")}
          </p>
        </m.div>
      )}
    </m.div>
  )
}

function SongLikeButton({ song }: { song: Track }) {
  const { t } = useT()
  const userId = useAuth((s) => s.user?.id)
  const loggedIn = useAuth((s) => !!s.jwt)
  const check = useQuery({
    queryKey: ["musicdex", "like-check", userId, song.id],
    enabled: loggedIn,
    queryFn: ({ signal }) => musicApi.checkLikes([song.id], signal),
    staleTime: 30 * 60 * 1000,
  })
  const liked = check.data?.[0] ?? !!song.liked
  const { saving, toggleLike } = useSongLike(song.id, liked)
  const label = liked
    ? t("musicdex.songList.unlikeSong")
    : t("musicdex.songList.likeSong")
  return (
    <Button
      variant="ghost"
      size="icon-sm"
      aria-label={label}
      title={label}
      disabled={saving || check.isLoading}
      onClick={() => void toggleLike()}
    >
      {liked ? <HeartFillIcon className="text-primary" /> : <HeartIcon />}
    </Button>
  )
}

/** Drains over the skip delay, so a pending skip does not look stuck. */
function SkipCountdown() {
  return (
    <svg
      viewBox="0 0 16 16"
      aria-hidden="true"
      className="mr-1 inline-block size-3 -rotate-90 align-[-2px]"
      fill="none"
      stroke="currentColor"
      strokeWidth={3}
    >
      <circle cx={8} cy={8} r={6} opacity={0.25} />
      <m.circle
        cx={8}
        cy={8}
        r={6}
        initial={{ pathLength: 1 }}
        animate={{ pathLength: 0 }}
        transition={{ duration: AUTO_SKIP_DELAY_MS / 1000, ease: "linear" }}
      />
    </svg>
  )
}

function MusicQueue({ docked = false }: { docked?: boolean }) {
  const queue = useMusicPlayer((s) => s.queue)
  const isMusic = useMusicPlayer((s) => !s.current?.watchPath)
  const english = useSettings((s) => s.useEnglishName)
  const { t } = useT()
  return (
    <div className={docked ? "flex h-full flex-col p-0" : "p-5"}>
      <div className="music-queue-heading flex items-center justify-between gap-4 pb-4.5">
        <div>
          <h2 className="mt-2 flex items-center gap-2.25 text-[22px] font-[650] tracking-[-0.04em]">
            {t("musicdex.player.upNext")}
            <span className="rounded-[20px] bg-muted px-1.75 py-0.75 text-[10px] font-medium tracking-normal text-muted-foreground">
              {queue.length}
            </span>
          </h2>
        </div>
        {queue.length > 0 && (
          <Button
            size="xs"
            variant="ghost"
            onClick={() => useMusicPlayer.getState().clearQueue()}
          >
            {t("musicdex.player.clearQueue")}
          </Button>
        )}
      </div>
      {queue.length ? (
        <ol
          className={cn(
            "min-h-0 overflow-y-auto",
            docked ? "max-h-none flex-1 max-md:max-h-65" : "max-h-85"
          )}
        >
          {queue.map((song, index) => (
            <li
              key={`${song.id}-${index}`}
              className="group flex items-center gap-2.25 py-2.25"
            >
              <span className="w-3.75 shrink-0 text-[9px] text-muted-foreground">
                {index + 1}
              </span>
              <div className="music-queue-art size-9 shrink-0">
                <MusicArtwork
                  src={
                    song.art ||
                    `https://i.ytimg.com/vi/${song.video_id}/mqdefault.jpg`
                  }
                  seed={song.id}
                />
              </div>
              <button
                className="min-w-0 flex-1 text-left"
                onClick={() => {
                  for (let i = 0; i <= index; i++)
                    useMusicPlayer.getState().next()
                }}
              >
                <span className="block truncate text-xs font-medium">
                  {song.name}
                </span>
                <span className="mt-1 block truncate text-[10px] text-muted-foreground">
                  {(english && song.channel?.english_name) ||
                    song.channel?.name}
                </span>
              </button>
              <Button
                variant="ghost"
                size="icon-xs"
                className="text-muted-foreground hover:text-muted-foreground"
                aria-label={t("musicdex.player.removeFromQueue", {
                  name: song.name,
                })}
                onClick={() => useMusicPlayer.getState().removeFromQueue(index)}
              >
                <XIcon />
              </Button>
            </li>
          ))}
        </ol>
      ) : (
        <div className="flex flex-col items-start gap-3 py-7.5 text-[12px] text-muted-foreground">
          <PlaylistIcon className="size-7" />
          <p>{t("musicdex.player.emptyQueue")}</p>
          {isMusic && (
            <span className="text-[11px]">
              {t("musicdex.player.emptyQueueHint")}
            </span>
          )}
        </div>
      )}
    </div>
  )
}
