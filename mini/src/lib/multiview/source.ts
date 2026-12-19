import type { Stream } from "./types.ts"

const YOUTUBE_ID = /^[\w-]{11}$/
const TWITCH_LOGIN = /^[a-zA-Z0-9_]{1,25}$/
/** Paths on twitch.tv that are not somebody's channel. */
const TWITCH_RESERVED = new Set([
  "directory",
  "downloads",
  "login",
  "settings",
  "signup",
  "videos",
  "popout",
  "embed",
])
/** Path prefixes that put a video id in the next segment. */
const ID_PATHS = new Set(["live", "shorts", "embed", "v", "watch"])

const hostIs = (host: string, domain: string) =>
  host === domain || host.endsWith(`.${domain}`)

const video = (videoId: string): Stream => ({ type: "video", videoId })

/**
 * Reads whatever a person pastes into the picker: a YouTube or Holodex link,
 * a bare video id, or a Twitch channel. `null` when it is none of those.
 */
export function parseSource(input: string): Stream | null {
  const text = input.trim()
  if (!text) return null
  if (YOUTUBE_ID.test(text)) return video(text)

  let url: URL
  try {
    url = new URL(/^(?:https?:)?\/\//i.test(text) ? text : `https://${text}`)
  } catch {
    return null
  }
  const host = url.hostname.toLowerCase()
  const segments = url.pathname.split("/").filter(Boolean)

  if (host === "youtu.be") {
    return segments[0] && YOUTUBE_ID.test(segments[0])
      ? video(segments[0])
      : null
  }
  if (hostIs(host, "youtube.com") || hostIs(host, "holodex.net")) {
    const v = url.searchParams.get("v")
    if (v && YOUTUBE_ID.test(v)) return video(v)
    const id = ID_PATHS.has(segments[0]) ? segments[1] : undefined
    return id && YOUTUBE_ID.test(id) ? video(id) : null
  }
  if (hostIs(host, "twitch.tv")) {
    const login = segments[0]
    if (
      login &&
      TWITCH_LOGIN.test(login) &&
      !TWITCH_RESERVED.has(login.toLowerCase())
    ) {
      return { type: "twitch", login: login.toLowerCase() }
    }
  }
  return null
}
