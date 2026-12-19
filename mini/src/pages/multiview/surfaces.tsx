import { useEffect, useRef } from "preact/hooks"
import { twitchPlayerUrl } from "../../lib/multiview/chat.ts"
import { hub } from "./players.ts"

/**
 * The element a YouTube player lives in. It has no Preact children: the player
 * API puts its own iframe inside, and the iframe is only ever resized.
 */
export function YoutubeSurface({
  cellId,
  videoId,
  muted,
}: {
  cellId: string
  videoId: string
  muted: boolean
}) {
  const host = useRef<HTMLDivElement>(null)
  // Initial values only; later changes go through the hub, not through props.
  const initial = useRef({ videoId, muted })

  useEffect(() => {
    const { videoId, muted } = initial.current
    hub.attach(cellId, host.current!, videoId, muted)
    return () => hub.detach(cellId)
  }, [cellId])

  useEffect(() => hub.setVideo(cellId, videoId), [cellId, videoId])

  return <div class="mv-surface" ref={host} />
}

export function TwitchSurface({
  login,
  muted,
}: {
  login: string
  muted: boolean
}) {
  // Only the first `muted` counts: changing it later must not restart playback.
  const initialMuted = useRef(muted)
  return (
    <iframe
      class="mv-surface mv-frame"
      src={twitchPlayerUrl(login, location.hostname, initialMuted.current)}
      title={`Twitch: ${login}`}
      allow="autoplay; fullscreen; picture-in-picture"
      allowFullScreen
    />
  )
}
