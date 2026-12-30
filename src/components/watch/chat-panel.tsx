import type { ReactNode } from "react"
import { cn } from "cn"

import {
  ArrowSquareOutIcon,
  ChatbubblesIcon,
  TldexIcon,
  XIcon,
} from "@/components/icons"
import { ChatPanels } from "@/components/multiview/chat-panels"
import { Button } from "@/components/ui/button"
import { useT } from "@/lib/i18n"
import { togglePanel } from "@/lib/multiview/chat"
import type { MultiviewVideo } from "@/lib/multiview/types"
import { applyStreamUpdate } from "@/lib/watch/queries"
import { useWatch, type ChatKind } from "@/stores/watch"
import { WATCH_PLAYER } from "./playback"

export function ChatPanel({
  videoId,
  stream,
  kind,
  onClose,
  className,
}: {
  videoId: string
  stream: MultiviewVideo
  kind: ChatKind
  /** Left out where something else closes it. */
  onClose?: () => void
  className?: string
}) {
  const { t } = useT()
  const panels = useWatch((s) => s[kind].panels)
  const setChat = useWatch((s) => s.setChat)
  const { source } = stream
  const hasTl = source.provider === "youtube"
  const showChat = panels.chat || !hasTl
  const showTl = panels.tl && hasTl

  const popOut = () =>
    window.open(
      `https://www.youtube.com/live_chat?${new URLSearchParams({ is_popout: "1", v: stream.id })}`,
      "_blank",
      "popup,width=420,height=720"
    )

  return (
    <section
      aria-label={t("views.multiview.chat")}
      className={cn("flex flex-col overflow-hidden bg-card", className)}
    >
      <div className="flex shrink-0 items-center gap-1 border-b p-1.5">
        <PanelToggle
          on={showChat}
          disabled={!hasTl}
          onClick={() => setChat(kind, { panels: togglePanel(panels, "chat") })}
        >
          <ChatbubblesIcon className="size-4.5" />
          {t("views.multiview.chat")}
        </PanelToggle>
        {hasTl && (
          <PanelToggle
            on={showTl}
            onClick={() => setChat(kind, { panels: togglePanel(panels, "tl") })}
          >
            <TldexIcon className="size-5" />
            TLdex
          </PanelToggle>
        )}
        <div className="ml-auto flex text-muted-foreground">
          {hasTl && kind === "live" && (
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={t("component.videoCard.popoutChat")}
              title={t("component.videoCard.popoutChat")}
              onClick={popOut}
            >
              <ArrowSquareOutIcon />
            </Button>
          )}
          {onClose && (
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={t("views.watch.hideChat")}
              title={t("views.watch.hideChat")}
              onClick={onClose}
            >
              <XIcon />
            </Button>
          )}
        </div>
      </div>
      <ChatPanels
        video={stream}
        sourceCellId={WATCH_PLAYER}
        showChat={showChat}
        showTl={showTl}
        onVideoUpdate={(update) => applyStreamUpdate(videoId, update)}
      />
    </section>
  )
}

function PanelToggle({
  on,
  disabled,
  onClick,
  children,
}: {
  on: boolean
  disabled?: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <Button
      variant="ghost"
      size="sm"
      aria-pressed={on}
      disabled={disabled}
      className={cn(
        "disabled:opacity-100",
        on ? "bg-muted [&_svg]:text-brand" : "text-muted-foreground"
      )}
      onClick={onClick}
    >
      {children}
    </Button>
  )
}
