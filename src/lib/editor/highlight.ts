import type { Span } from "./types.ts"

export interface Segment {
  text: string
  match: boolean
}

/**
 * Cuts a title into plain and matched runs. The server counts code points, so
 * this indexes an array of them: slicing the string would be off by one for
 * every emoji before a match.
 */
export function segmentTitle(title: string, spans: readonly Span[]): Segment[] {
  const points = Array.from(title)
  const segments: Segment[] = []
  let at = 0
  const push = (end: number, match: boolean) => {
    if (end <= at) return
    segments.push({ text: points.slice(at, end).join(""), match })
    at = end
  }
  // Overlapping and touching spans merge into one highlight.
  const merged: Span[] = []
  for (const span of [...spans].sort((a, b) => a.start - b.start)) {
    const start = Math.max(0, span.start)
    const end = Math.min(points.length, span.end)
    if (end <= start) continue
    const last = merged.at(-1)
    if (last && start <= last.end) last.end = Math.max(last.end, end)
    else merged.push({ start, end })
  }
  for (const span of merged) {
    push(span.start, false)
    push(span.end, true)
  }
  push(points.length, false)
  return segments
}
