import { useEffect, useEffectEvent, useRef, useState } from "react"

import {
  ArrowClockwiseIcon,
  ArrowSquareOutIcon,
  WarningIcon,
} from "@/components/icons"
import { Button } from "@/components/ui/button"
import { useT } from "@/lib/i18n"
import { youtubeLang } from "@/lib/multiview/stream"
import type { PlayableSource } from "@/lib/multiview/types"
import { createTwitchPlayer } from "@/lib/player/twitch-player"
import type { PlayerState } from "@/lib/player/types"
import {
  createYoutubePlayer,
  type YoutubeController,
} from "@/lib/player/youtube-player"
import { playbackHub } from "@/stores/multiview-playback"
import { useMusicPlayer } from "@/stores/music-player"
import { useSettings } from "@/stores/settings"
import { WATCH_PLAYER } from "./playback"

interface WatchPlayerProps {
  source: PlayableSource
  /** Seconds, when the link points at a moment. */
  start?: number
  autoplay: boolean
  onEnded: () => void
  /** Asks for this component to be replaced with a fresh one. */
  onReload: () => void
}

/** The video, sharing the page's sound with the music player. */
export function WatchPlayer({
  source,
  start,
  autoplay,
  onEnded,
  onReload,
}: WatchPlayerProps) {
  const { t } = useT()
  const [failed, setFailed] = useState(false)

  const onStateChange = (state: PlayerState) => {
    playbackHub.refresh(WATCH_PLAYER)
    if (state === "playing") useMusicPlayer.getState().pause()
    if (state === "ended") onEnded()
  }

  useEffect(
    () =>
      useMusicPlayer.subscribe((state, previous) => {
        if (state.playing && !previous.playing)
          playbackHub.controller(WATCH_PLAYER)?.pause()
      }),
    []
  )

  if (failed)
    return (
      <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-4 text-center text-sm text-white">
        <WarningIcon className="size-6" />
        {t("views.multiview.playerLoadFailed")}
        <div className="flex flex-wrap justify-center gap-2">
          <Button size="sm" variant="secondary" onClick={onReload}>
            <ArrowClockwiseIcon data-icon="inline-start" />
            {t("views.watch.chat.retryBtn")}
          </Button>
          <Button
            size="sm"
            variant="secondary"
            nativeButton={false}
            render={
              <a href={source.url} target="_blank" rel="noopener noreferrer" />
            }
          >
            <ArrowSquareOutIcon data-icon="inline-start" />
            {t("component.videoCard.openOnPlatform", {
              platform: source.provider === "twitch" ? "Twitch" : "YouTube",
            })}
          </Button>
        </div>
      </div>
    )

  const shared = { onStateChange, onLoadError: () => setFailed(true) }
  return source.provider === "youtube" ? (
    // Not keyed by video: replacing the embed would drop out of fullscreen.
    <YoutubeStage
      videoId={source.videoId}
      start={start}
      autoplay={autoplay}
      {...shared}
    />
  ) : (
    <TwitchStage key={source.url} source={source} {...shared} />
  )
}

interface StageCallbacks {
  onStateChange: (state: PlayerState) => void
  onLoadError: () => void
}

function YoutubeStage({
  videoId,
  start,
  autoplay,
  ...callbacks
}: StageCallbacks & { videoId: string; start?: number; autoplay: boolean }) {
  const host = useRef<HTMLDivElement>(null)
  const player = useRef<YoutubeController>(null)
  const shown = useRef<{ videoId: string; start?: number }>({ videoId, start })
  const stateChanged = useEffectEvent(callbacks.onStateChange)
  const loadFailed = useEffectEvent(callbacks.onLoadError)

  const create = useEffectEvent((node: HTMLElement) => {
    shown.current = { videoId, start }
    return createYoutubePlayer({
      host: node,
      videoId,
      start,
      autoplay,
      lang: youtubeLang(useSettings.getState().lang),
      muted: false,
      onReady: () => playbackHub.refresh(WATCH_PLAYER),
      onStateChange: (state) => stateChanged(state),
      onLoadError: () => loadFailed(),
    })
  })

  useEffect(() => {
    if (!host.current) return
    const created = create(host.current)
    player.current = created
    const release = playbackHub.register(WATCH_PLAYER, created)
    return () => {
      player.current = null
      release()
      created.destroy()
    }
  }, [])

  const follow = useEffectEvent((next: { videoId: string; start?: number }) => {
    const previous = shown.current
    shown.current = next
    if (next.videoId !== previous.videoId) {
      player.current?.load({ ...next, autoplay })
    } else if (next.start !== undefined && next.start !== previous.start) {
      player.current?.seekTo(next.start)
      player.current?.play()
    }
  })
  useEffect(() => follow({ videoId, start }), [videoId, start])

  return <div ref={host} className="absolute inset-0" />
}

function TwitchStage({
  source,
  ...callbacks
}: StageCallbacks & {
  source: Extract<PlayableSource, { provider: "twitch" }>
}) {
  const host = useRef<HTMLDivElement>(null)
  const stateChanged = useEffectEvent(callbacks.onStateChange)
  const loadFailed = useEffectEvent(callbacks.onLoadError)

  const create = useEffectEvent((node: HTMLElement) =>
    createTwitchPlayer({
      host: node,
      muted: false,
      onReady: () => playbackHub.refresh(WATCH_PLAYER),
      onStateChange: (state) => stateChanged(state),
      onLoadError: () => loadFailed(),
      ...(source.channel
        ? { channel: source.channel }
        : { videoId: source.videoId! }),
    })
  )

  useEffect(() => {
    if (!host.current) return
    const created = create(host.current)
    const release = playbackHub.register(WATCH_PLAYER, created)
    return () => {
      release()
      created.destroy()
    }
  }, [])

  return <div ref={host} className="absolute inset-0 [&_iframe]:size-full" />
}
