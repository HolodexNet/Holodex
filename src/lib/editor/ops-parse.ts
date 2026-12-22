/** Reads the Quick Ops boxes: one video or channel per line. */
import { parseChannelInput } from "../channel-request.ts"

export const OPS_LIMIT = 50

export interface ParsedLines {
  /** Unique ids, in the order they first appeared. */
  ids: string[]
  duplicates: number
  invalid: { line: number; text: string; reason: string }[]
}

type LineResult = { id: string } | { reason: string }

const VIDEO_ID = /^[\w-]{11}$/

function videoLine(text: string): LineResult {
  if (VIDEO_ID.test(text)) return { id: text }
  let url: URL
  try {
    url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`)
  } catch {
    return { reason: "Not a video link or id" }
  }
  const host = url.hostname.toLowerCase().replace(/^(?:www|m)\./, "")
  const [first = "", second = "", third = ""] = url.pathname
    .split("/")
    .filter(Boolean)
  let id: string | null = null
  if (host === "youtu.be") id = first
  else if (host === "youtube.com" || host === "music.youtube.com") {
    if (first === "watch") id = url.searchParams.get("v")
    else if (["shorts", "live", "embed", "v"].includes(first)) id = second
  } else if (/(?:^|\.)holodex\.net$/.test(host)) {
    if (first === "watch") id = second || url.searchParams.get("v")
    else if (first === "edit" && second === "video") id = third
  } else return { reason: "Not a YouTube or Holodex link" }
  return id && VIDEO_ID.test(id) ? { id } : { reason: "No video id in link" }
}

function channelLine(text: string): LineResult {
  const channel = parseChannelInput(text)
  switch (channel.kind) {
    case "id":
      return { id: channel.id }
    case "handle":
      // Handles are case-insensitive, so this also catches duplicates.
      return { id: `@${channel.handle.toLowerCase()}` }
    case "video":
      return { reason: "That is a video link, not a channel" }
    case "vanity":
      return { reason: "/c/ and /user/ links can't be looked up" }
    default:
      return { reason: "Not a channel link, @handle or UC id" }
  }
}

function parseLines(
  input: string,
  read: (text: string) => LineResult
): ParsedLines {
  const ids = new Set<string>()
  const parsed: ParsedLines = { ids: [], duplicates: 0, invalid: [] }
  input.split("\n").forEach((raw, index) => {
    const text = raw.trim()
    if (!text) return
    const result = read(text)
    if ("reason" in result)
      parsed.invalid.push({ line: index + 1, text, reason: result.reason })
    else if (ids.has(result.id)) parsed.duplicates++
    else ids.add(result.id)
  })
  parsed.ids = [...ids]
  return parsed
}

export const parseVideoLines = (input: string) => parseLines(input, videoLine)
export const parseChannelLines = (input: string) =>
  parseLines(input, channelLine)
