import { useMemo, useState, type MouseEvent } from "react"
import { Link } from "react-router"
import { cn } from "cn"

import { useT } from "@/lib/i18n"
import { tokenizeText } from "@/lib/timestamps"
import { watchPath } from "@/lib/video"
import { useSettings } from "@/stores/settings"

const stampClass =
  "rounded px-0.5 font-medium text-brand tabular-nums hover:bg-primary hover:text-primary-foreground"

function Timestamp({
  videoId,
  text,
  seconds,
  onSeek,
}: {
  videoId: string
  text: string
  seconds: number
  onSeek?: (seconds: number) => void
}) {
  const redirectMode = useSettings((s) => s.redirectMode)
  if (redirectMode && !onSeek)
    return (
      <a
        href={`https://youtu.be/${videoId}?t=${seconds}`}
        target="_blank"
        rel="noopener noreferrer"
        className={stampClass}
      >
        {text}
      </a>
    )
  const seek = (event: MouseEvent) => {
    if (!onSeek || event.ctrlKey || event.metaKey || event.shiftKey) return
    event.preventDefault()
    onSeek(seconds)
  }
  return (
    <Link
      to={`${watchPath(videoId)}?t=${seconds}`}
      onClick={seek}
      className={stampClass}
    >
      {text}
    </Link>
  )
}

/**
 * Plain text from YouTube with its timestamps linked into the video, folded up
 * when it is long.
 */
export function TimestampedText({
  text,
  videoId,
  onSeek,
  className,
}: {
  text: string
  videoId: string
  /** For when the video is already on the page. */
  onSeek?: (seconds: number) => void
  className?: string
}) {
  const { t } = useT()
  const [expanded, setExpanded] = useState(false)
  const tokens = useMemo(() => tokenizeText(text), [text])
  const long = text.length > 280 || text.split("\n").length > 4

  return (
    <>
      <p
        className={cn(
          "wrap-anywhere whitespace-pre-wrap",
          long && !expanded && "line-clamp-4",
          className
        )}
      >
        {tokens.map((token, index) => {
          switch (token.kind) {
            case "text":
              return token.text
            case "time":
              return (
                <Timestamp
                  key={index}
                  videoId={videoId}
                  text={token.text}
                  seconds={token.seconds}
                  onSeek={onSeek}
                />
              )
            case "link":
              return (
                <a
                  key={index}
                  href={token.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-complement hover:underline"
                >
                  {token.text}
                </a>
              )
          }
        })}
      </p>
      {long && (
        <button
          type="button"
          aria-expanded={expanded}
          className="mt-0.5 rounded-sm text-xs text-muted-foreground focus-ring-sm hover:text-foreground"
          onClick={() => setExpanded(!expanded)}
        >
          {expanded
            ? t("component.description.showLess")
            : t("component.description.showMore")}
        </button>
      )}
    </>
  )
}
