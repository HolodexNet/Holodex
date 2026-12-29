import type { V3VideoList, Video } from "@/lib/types"

/** Development only: logs how v2 does against v3 for the same list. */

export interface Timing {
  ms: number
  bytes: number
  /** The server's X-Cache: hit, stale, miss, or none if it isn't cached. */
  cache: string
}

export interface Run<T> {
  result: Promise<T>
  timing: Timing
}

const history: Record<string, number[]> = {}

function median(key: string, ms: number): number {
  const all = (history[key] ??= [])
  all.push(ms)
  const sorted = [...all].sort((a, b) => a - b)
  const middle = sorted.length >> 1
  return sorted.length % 2
    ? sorted[middle]
    : (sorted[middle - 1] + sorted[middle]) / 2
}

export async function compareLists(
  route: string,
  label: string,
  v3: Run<V3VideoList>,
  v2: Run<Video[]>,
  signal?: AbortSignal
): Promise<void> {
  const [newer, older] = await Promise.allSettled([v3.result, v2.result])
  if (signal?.aborted) return
  const title = `[v2 vs v3] ${route} ${label}`
  if (newer.status === "rejected" || older.status === "rejected") {
    console.warn(`${title}: failed`, { v3: newer, v2: older })
    return
  }
  const v3Items = newer.value.items
  const v2Items = older.value
  if (!Array.isArray(v3Items) || !Array.isArray(v2Items)) {
    console.warn(`${title}: not a list`, { v3: newer.value, v2: v2Items })
    return
  }

  const row = (name: string, { ms, bytes, cache }: Timing, items: Video[]) => ({
    ms: Math.round(ms),
    "median ms": Math.round(median(`${route} ${name}`, ms)),
    runs: history[`${route} ${name}`].length,
    cache,
    KB: Math.round(bytes / 1024),
    items: items.length,
  })
  const missingFrom = (others: Video[], items: Video[]) => {
    const ids = new Set(others.map((video) => video.id))
    return items
      .filter((video) => !ids.has(video.id))
      .map(({ id, type, status, title }) => ({ id, type, status, title }))
  }

  const [a, b] = [v3.timing, v2.timing]
  const ratio = Math.max(a.ms, b.ms) / Math.max(Math.min(a.ms, b.ms), 1)
  const winner = a.ms < b.ms ? "v3" : "v2"
  console.groupCollapsed(
    `${title}: v3 ${Math.round(a.ms)} ms (${a.cache}), v2 ${Math.round(b.ms)} ms (${b.cache}), ${winner} ${ratio.toFixed(1)}x faster`
  )
  console.table({ v3: row("v3", a, v3Items), v2: row("v2", b, v2Items) })
  const onlyV3 = missingFrom(v2Items, v3Items)
  const onlyV2 = missingFrom(v3Items, v2Items)
  if (onlyV3.length) console.log("Only in v3:", onlyV3)
  if (onlyV2.length) console.log("Only in v2:", onlyV2)
  console.groupEnd()
}
