import { useState } from "react"
import { cn } from "cn"

import { ArrowSquareOutIcon } from "@/components/icons"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { useT } from "@/lib/i18n"
import { formatDuration } from "@/lib/time"
import type { TlMessage } from "@/lib/tldex/messages"
import { useTldex } from "@/stores/tldex"

export function MessageRow({
  ref,
  message,
  withAuthor,
  active,
  onSeek,
}: {
  ref?: React.Ref<HTMLDivElement>
  message: TlMessage
  withAuthor: boolean
  active: boolean
  onSeek?: (message: TlMessage) => void
}) {
  const showLocalTime = useTldex((s) => s.showLocalTime)
  const [authorOpen, setAuthorOpen] = useState(false)
  const relative =
    message.relativeMs &&
    `${message.relativeMs < 0 ? "-" : ""}${formatDuration(Math.abs(message.relativeMs))}`
  const time =
    showLocalTime || !relative
      ? new Date(message.timestamp).toLocaleTimeString()
      : relative

  return (
    <div
      ref={ref}
      // The archive can hold thousands of rows; let the browser skip rendering
      // the ones out of view.
      className={cn(
        "relative [contain-intrinsic-size:auto_1.5em] [content-visibility:auto]",
        withAuthor && "mt-1 border-t border-border/50 pt-1"
      )}
    >
      {withAuthor && (
        <button
          type="button"
          className={cn(
            "max-w-full cursor-pointer text-left text-[0.85em] wrap-anywhere hover:underline",
            message.is_owner
              ? "text-primary"
              : message.is_verified || message.is_moderator || message.is_vtuber
                ? "text-complement"
                : "text-muted-foreground"
          )}
          onClick={() => setAuthorOpen(true)}
        >
          {message.is_vtuber && "[Vtuber] "}
          {message.is_moderator && "[Mod] "}
          {message.name}
          {message.is_verified && <span className="font-extrabold"> ✓</span>}:
        </button>
      )}
      <div
        className={cn(
          "wrap-anywhere",
          active && "rounded-sm bg-primary/25",
          onSeek && "cursor-pointer hover:bg-muted/60"
        )}
        onClick={onSeek && (() => onSeek(message))}
      >
        <span className="mr-1 text-[0.85em] text-muted-foreground tabular-nums">
          {time}
        </span>
        {message.tokens.map((token, index) =>
          token.kind === "text" ? (
            <span key={index}>{token.text}</span>
          ) : (
            <img
              key={index}
              src={token.src}
              alt={token.alt}
              className="inline h-[1.3em] w-auto align-middle"
            />
          )
        )}
      </div>
      {authorOpen && (
        <AuthorDialog message={message} onClose={() => setAuthorOpen(false)} />
      )}
    </div>
  )
}

function AuthorDialog({
  message,
  onClose,
}: {
  message: TlMessage
  onClose: () => void
}) {
  const { t } = useT()
  const blocked = useTldex((s) => s.blocked.includes(message.name))
  const toggleBlocked = useTldex((s) => s.toggleBlocked)
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{message.name}</DialogTitle>
        </DialogHeader>
        <div className="flex flex-wrap gap-2">
          {message.channel_id && (
            <Button
              nativeButton={false}
              variant="outline"
              render={
                <a
                  href={`https://youtube.com/channel/${encodeURIComponent(message.channel_id)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                />
              }
            >
              <ArrowSquareOutIcon data-icon="inline-start" />
              YouTube
            </Button>
          )}
          {message.channel_id && message.is_vtuber && (
            <Button
              nativeButton={false}
              variant="outline"
              render={
                <a
                  href={`/channel/${encodeURIComponent(message.channel_id)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                />
              }
            >
              <ArrowSquareOutIcon data-icon="inline-start" />
              Holodex
            </Button>
          )}
          <Button
            variant={blocked ? "outline" : "destructive"}
            onClick={() => toggleBlocked(message.name)}
          >
            {blocked
              ? t("views.multiview.tlUnblock")
              : t("views.multiview.tlBlock")}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
