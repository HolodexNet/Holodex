import { toHalfWidth } from "./video-edit/timecode.ts"

export type TextToken =
  | { kind: "text"; text: string }
  | { kind: "time"; text: string; seconds: number }
  | { kind: "link"; text: string; href: string }

const TOKEN =
  /(https?:\/\/[^\s<>"「」『』（）]+)|(?<![\d:.])(?:(\d{1,2}):)?([0-5]?\d):([0-5]\d)(?![\d:])/g
const AFTER_URL = /[.,!?;:'、。！？…)\]]+$/

/** Finds the timestamps and web addresses people write in plain text. */
export function tokenizeText(text: string): TextToken[] {
  const tokens: TextToken[] = []
  let cursor = 0
  // Same length as the original, so positions in one are positions in the other.
  for (const match of toHalfWidth(text).matchAll(TOKEN)) {
    const [whole, url, hours, minutes, seconds] = match
    const { index } = match
    if (index > cursor)
      tokens.push({ kind: "text", text: text.slice(cursor, index) })
    const found = text.slice(index, index + whole.length)
    if (url) {
      const href = found.replace(AFTER_URL, "")
      tokens.push({ kind: "link", text: href, href })
      cursor = index + href.length
    } else {
      tokens.push({
        kind: "time",
        text: found,
        seconds:
          Number(hours ?? 0) * 3600 + Number(minutes) * 60 + Number(seconds),
      })
      cursor = index + found.length
    }
  }
  if (cursor < text.length)
    tokens.push({ kind: "text", text: text.slice(cursor) })
  return tokens
}
