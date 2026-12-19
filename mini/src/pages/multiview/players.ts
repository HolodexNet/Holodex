import { useEffect, useState } from "preact/hooks"
import type { CellId } from "../../lib/multiview/types.ts"

/** Just the slice of the YouTube IFrame Player API this page uses. */
interface YTVideoData {
  video_id?: string
  title?: string
  author?: string
  isLive?: boolean
}

interface YTPlayer {
  playVideo(): void
  pauseVideo(): void
  mute(): void
  unMute(): void
  isMuted(): boolean
  setVolume(volume: number): void
  getVolume(): number
  seekTo(seconds: number, allowSeekAhead: boolean): void
  getDuration(): number
  getPlayerState(): number
  loadVideoById(videoId: string): void
  getVideoData(): YTVideoData
  destroy(): void
}

interface YTNamespace {
  Player: new (
    element: HTMLElement,
    options: {
      width: string
      height: string
      videoId: string
      playerVars: Record<string, string | number>
      events: {
        onReady: () => void
        onStateChange: () => void
        onError: (event: { data: number }) => void
        onAutoplayBlocked?: () => void
      }
    }
  ) => YTPlayer
}

declare global {
  interface Window {
    YT?: YTNamespace
    onYouTubeIframeAPIReady?: () => void
  }
}

const API_URL = "https://www.youtube.com/iframe_api"

let apiPromise: Promise<YTNamespace> | undefined

/** Loads the API script once; a failed load may be retried. */
function loadApi(): Promise<YTNamespace> {
  if (window.YT?.Player) return Promise.resolve(window.YT)
  apiPromise ??= new Promise<YTNamespace>((resolve, reject) => {
    const previous = window.onYouTubeIframeAPIReady
    window.onYouTubeIframeAPIReady = () => {
      previous?.()
      resolve(window.YT!)
    }
    const script = document.createElement("script")
    script.src = API_URL
    script.async = true
    script.onerror = () => {
      script.remove()
      apiPromise = undefined
      reject(new Error("Couldn't load the YouTube player"))
    }
    document.head.appendChild(script)
  })
  return apiPromise
}

type PlayState = "unstarted" | "playing" | "paused" | "buffering" | "ended"

export interface PlayerInfo {
  ready: boolean
  state: PlayState
  muted: boolean
  volume: number
  /** `undefined` until the player knows; chats only need to know it is false. */
  isLive?: boolean
  title?: string
  author?: string
  /** YouTube's error code, e.g. 150 when embedding is disabled. */
  error?: number
}

const STATES: Record<number, PlayState> = {
  [-1]: "unstarted",
  0: "ended",
  1: "playing",
  2: "paused",
  3: "buffering",
  5: "unstarted",
}

const POLL_MS = 2000

interface Entry {
  host: HTMLElement
  videoId: string
  muted: boolean
  player?: YTPlayer
  holder?: HTMLElement
  destroyed: boolean
}

const blank = (muted: boolean): PlayerInfo => ({
  ready: false,
  state: "unstarted",
  muted,
  volume: 100,
})

const sameInfo = (a: PlayerInfo, b: PlayerInfo) =>
  a.ready === b.ready &&
  a.state === b.state &&
  a.muted === b.muted &&
  a.volume === b.volume &&
  a.isLive === b.isLive &&
  a.title === b.title &&
  a.author === b.author &&
  a.error === b.error

/**
 * Owns every YT.Player, keyed by cell id. Components attach a host element
 * and never touch the iframe, so moving or resizing a cell cannot reload it.
 */
class PlayerHub {
  private entries = new Map<CellId, Entry>()
  private infos = new Map<CellId, PlayerInfo>()
  private listeners = new Set<() => void>()
  private timer: ReturnType<typeof setInterval> | undefined

  info(id: CellId): PlayerInfo | undefined {
    return this.infos.get(id)
  }

  subscribe(listener: () => void) {
    this.listeners.add(listener)
    return () => void this.listeners.delete(listener)
  }

  private notify() {
    this.listeners.forEach((listener) => listener())
  }

  private patch(id: CellId, next: Partial<PlayerInfo>) {
    const current = this.infos.get(id)
    if (!current) return
    const merged = { ...current, ...next }
    if (sameInfo(current, merged)) return
    this.infos.set(id, merged)
    this.notify()
  }

  attach(id: CellId, host: HTMLElement, videoId: string, muted: boolean) {
    this.detach(id)
    const entry: Entry = { host, videoId, muted, destroyed: false }
    this.entries.set(id, entry)
    this.infos.set(id, blank(muted))
    this.notify()
    this.create(id, entry)
    this.timer ??= setInterval(() => this.poll(), POLL_MS)
  }

  private create(id: CellId, entry: Entry) {
    loadApi()
      .then((YT) => {
        if (entry.destroyed) return
        // The API swaps this element for an iframe; React-style frameworks
        // must not own it, so it is made here and Preact never sees it.
        const holder = document.createElement("div")
        entry.host.appendChild(holder)
        entry.holder = holder
        const player: YTPlayer = new YT.Player(holder, {
          width: "100%",
          height: "100%",
          videoId: entry.videoId,
          playerVars: {
            autoplay: 1,
            playsinline: 1,
            rel: 0,
            origin: location.origin,
          },
          events: {
            onReady: () => {
              if (entry.destroyed) return
              entry.player = player
              if (entry.muted) player.mute()
              this.refresh(id)
              this.patch(id, { ready: true })
            },
            onStateChange: () => this.refresh(id),
            onError: (event) => this.patch(id, { error: event.data }),
            // Sound before any click is refused; start muted instead of stuck.
            onAutoplayBlocked: () => {
              player.mute()
              player.playVideo()
              this.refresh(id)
            },
          },
        })
      })
      .catch((error: Error) => {
        if (!entry.destroyed)
          this.patch(id, { error: -1, title: error.message })
      })
  }

  /** Pulls the player's own state, which its built-in controls can change. */
  private refresh(id: CellId) {
    const player = this.entries.get(id)?.player
    if (!player) return
    try {
      const data = player.getVideoData()
      this.patch(id, {
        state: STATES[player.getPlayerState()] ?? "unstarted",
        muted: player.isMuted(),
        volume: Math.round(player.getVolume()),
        isLive: data.isLive,
        title: data.title || undefined,
        author: data.author || undefined,
        error: undefined,
      })
    } catch {
      // A player mid-teardown throws; the next poll will sort it out.
    }
  }

  private poll() {
    if (document.hidden) return
    for (const id of this.entries.keys()) this.refresh(id)
  }

  /** Points an attached player at another video, without a new iframe. */
  setVideo(id: CellId, videoId: string) {
    const entry = this.entries.get(id)
    if (!entry || entry.videoId === videoId) return
    entry.videoId = videoId
    this.patch(id, { error: undefined, isLive: undefined, title: undefined })
    entry.player?.loadVideoById(videoId)
  }

  detach(id: CellId) {
    const entry = this.entries.get(id)
    if (!entry) return
    entry.destroyed = true
    try {
      entry.player?.destroy()
    } catch {
      // Already gone with its element.
    }
    entry.holder?.remove()
    this.entries.delete(id)
    this.infos.delete(id)
    if (!this.entries.size && this.timer) {
      clearInterval(this.timer)
      this.timer = undefined
    }
    this.notify()
  }

  /** A fresh iframe, for a player that has stalled or errored. */
  reload(id: CellId) {
    const entry = this.entries.get(id)
    if (!entry) return
    try {
      entry.player?.destroy()
    } catch {
      // Ignored: the holder is dropped below either way.
    }
    entry.holder?.remove()
    entry.player = undefined
    entry.holder = undefined
    this.infos.set(id, blank(entry.muted))
    this.notify()
    this.create(id, entry)
  }

  private act(id: CellId, run: (player: YTPlayer) => void) {
    const player = this.entries.get(id)?.player
    if (!player) return
    try {
      run(player)
    } catch {
      // Commands to a half-initialised player are simply dropped.
    }
    this.refresh(id)
  }

  play = (id: CellId) => this.act(id, (p) => p.playVideo())
  pause = (id: CellId) => this.act(id, (p) => p.pauseVideo())

  setMuted(id: CellId, muted: boolean) {
    const entry = this.entries.get(id)
    if (entry) entry.muted = muted
    this.act(id, (p) => (muted ? p.mute() : p.unMute()))
  }

  setVolume(id: CellId, volume: number) {
    this.act(id, (p) => {
      p.setVolume(volume)
      if (volume > 0 && p.isMuted()) p.unMute()
    })
  }

  /** Sound from this cell only. */
  solo(id: CellId) {
    for (const other of this.entries.keys()) this.setMuted(other, other !== id)
  }

  /** Seeks to the live edge; returns whether the player was live. */
  seekLive(id: CellId): boolean {
    let moved = false
    this.act(id, (p) => {
      const duration = p.getDuration()
      if (p.getVideoData().isLive === false || !(duration > 0)) return
      p.seekTo(duration, true)
      p.playVideo()
      moved = true
    })
    return moved
  }

  ids(): CellId[] {
    return [...this.entries.keys()]
  }

  allMuted(): boolean {
    return [...this.infos.values()].every((info) => info.muted)
  }
}

export const hub = new PlayerHub()

/** Re-renders the caller whenever any player's state changes. */
export function useHub(): PlayerHub {
  const [, setTick] = useState(0)
  useEffect(() => hub.subscribe(() => setTick((n) => n + 1)), [])
  return hub
}
