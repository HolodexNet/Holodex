import { segmentTitle } from "@/lib/editor/highlight"
import type { Span } from "@/lib/editor/types"

export function HighlightedTitle({
  title,
  spans,
}: {
  title: string
  spans: readonly Span[]
}) {
  return segmentTitle(title, spans).map((segment, index) =>
    segment.match ? (
      <mark
        key={index}
        className="rounded-xs bg-primary/25 text-foreground underline decoration-primary decoration-2 underline-offset-2"
      >
        {segment.text}
      </mark>
    ) : (
      segment.text
    )
  )
}
