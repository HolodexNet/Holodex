import { useEffect, useSyncExternalStore, type RefObject } from "react"

import type { VideoSong } from "@/lib/types"
import { playbackHub } from "@/stores/multiview-playback"

/** The page's one player, by the name the shared playback hub knows it. */
export const WATCH_PLAYER = "watch"
export const PLAYER_ELEMENT = "watch-player"

/** Seconds, as of the hub's last look at the player. */
export const position = () =>
  playbackHub.getStatus(WATCH_PLAYER)?.currentTime ?? 0

export function seekTo(seconds: number) {
  const player = playbackHub.controller(WATCH_PLAYER)
  if (!player) return
  player.seekTo(seconds)
  player.play()
  document
    .getElementById(PLAYER_ELEMENT)
    ?.scrollIntoView({ block: "nearest", behavior: "smooth" })
}

export const usePosition = () =>
  useSyncExternalStore(playbackHub.subscribe, position)

export const useIsPlaying = () =>
  useSyncExternalStore(
    playbackHub.subscribe,
    () => playbackHub.getStatus(WATCH_PLAYER)?.state === "playing"
  )

/** Index of the song being sung, or -1. Songs are in order of their start. */
export const useCurrentSong = (songs: readonly VideoSong[]) =>
  useSyncExternalStore(playbackHub.subscribe, () => {
    const now = position()
    if (now <= 0) return -1
    return songs.findIndex((song) => now >= song.start && now < song.end)
  })

/** Keeps the current row of a scrolling list in view, without moving the page. */
export function useFollowRow(
  list: RefObject<HTMLElement | null>,
  index: number
) {
  useEffect(() => {
    const node = list.current
    const row = node?.children[index]
    if (!node || !(row instanceof HTMLElement)) return
    node.scrollTo({
      top: row.offsetTop - (node.clientHeight - row.clientHeight) / 2,
      behavior: "smooth",
    })
  }, [list, index])
}
