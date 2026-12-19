/**
 * Channel RSS parsing. Regex only: the Worker has a few ms of CPU, so no XML
 * parser, and the feeds have a fixed, machine-generated layout.
 */

export interface FeedEntry {
  id: string
  /** Epoch ms the entry was published. */
  published: number
}

/** videoId always precedes published inside an <entry>. */
const ENTRY =
  /<yt:videoId>([\w-]{11})<\/yt:videoId>[\s\S]*?<published>([^<]+)<\/published>/g

export function feedUrl(channelId: string): string {
  return `https://www.youtube.com/feeds/videos.xml?channel_id=${channelId}`
}

/** Entries of a channel feed (latest ~15 uploads, including live frames). */
export function parseFeed(xml: string): FeedEntry[] {
  const out: FeedEntry[] = []
  for (const m of xml.matchAll(ENTRY)) {
    const published = Date.parse(m[2])
    if (Number.isFinite(published)) out.push({ id: m[1], published })
  }
  return out
}
