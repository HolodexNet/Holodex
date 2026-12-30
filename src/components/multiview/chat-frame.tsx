import {
  CaretLeftIcon,
  CaretRightIcon,
  ChatbubblesIcon,
  TldexIcon,
} from "@/components/icons"
import { Button } from "@/components/ui/button"
import { useT } from "@/lib/i18n"
import {
  chatScaleForWidth,
  neighbourTarget,
  togglePanel,
} from "@/lib/multiview/chat"
import { GRID_SIZE } from "@/lib/multiview/grid"
import type { CellId, ChatContent } from "@/lib/multiview/types"
import { useMultiview } from "@/stores/multiview"
import { ChatPanels } from "./chat-panels"
import { ChatTargetMenu } from "./chat-target-menu"
import { accentColor, useAccents, useResolvedChat } from "./selectors"
import { useStageSize } from "./stage-size"

/** Below this the header drops its labels. */
const COMPACT_WIDTH = 200

export function ChatFrame({
  cellId,
  content,
}: {
  cellId: CellId
  content: ChatContent
}) {
  const { t } = useT()
  const stage = useStageSize()
  const widthUnits = useMultiview(
    (s) => s.cells.find((cell) => cell.id === cellId)?.rect.w ?? 0
  )
  const setChatPanels = useMultiview((s) => s.setChatPanels)
  const setChatTarget = useMultiview((s) => s.setChatTarget)
  const resolved = useResolvedChat(cellId)
  const video = resolved?.video ?? null
  const sourceCellId = resolved?.sourceCellId ?? null
  const accents = useAccents()
  const accent = accentColor(
    sourceCellId ? accents.get(sourceCellId) : undefined
  )

  const width = (stage.width * widthUnits) / GRID_SIZE
  const compact = width < COMPACT_WIDTH
  const { panels } = content
  const tlAvailable = video?.source.provider === "youtube"
  const showTl = panels.tl && tlAvailable
  const showChat = panels.chat || !tlAvailable

  const cells = useMultiview((s) => s.cells)
  const previous = neighbourTarget(cells, sourceCellId, -1)
  const next = neighbourTarget(cells, sourceCellId, 1)

  return (
    <div className="flex size-full flex-col bg-card">
      <div className="flex shrink-0 items-center gap-0.5 p-1">
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label={t("views.multiview.chatTarget.previous")}
          disabled={!previous}
          onClick={() => previous && setChatTarget(cellId, previous)}
        >
          <CaretLeftIcon />
        </Button>
        <ChatTargetMenu cellId={cellId} compact={compact} />
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label={t("views.multiview.chatTarget.next")}
          disabled={!next}
          onClick={() => next && setChatTarget(cellId, next)}
        >
          <CaretRightIcon />
        </Button>
        {tlAvailable && (
          <>
            <Button
              variant={"ghost"}
              size="icon-sm"
              className="h-6 py-0"
              aria-label={t("views.multiview.chat")}
              aria-pressed={panels.chat}
              title={t("views.multiview.chat")}
              onClick={() => setChatPanels(cellId, togglePanel(panels, "chat"))}
            >
              <ChatbubblesIcon className={panels.chat ? "text-primary" : ""} />
            </Button>
            <Button
              variant={"ghost"}
              size="icon-sm"
              className="h-6 py-0"
              aria-label={t("views.multiview.tl")}
              aria-pressed={panels.tl}
              title={t("views.multiview.tl")}
              onClick={() => setChatPanels(cellId, togglePanel(panels, "tl"))}
            >
              <TldexIcon
                accent={accent}
                className={panels.tl ? "size-6 text-primary" : "size-6"}
              />
            </Button>
          </>
        )}
      </div>
      {video ? (
        <ChatPanels
          video={video}
          sourceCellId={sourceCellId}
          showChat={showChat}
          showTl={!!showTl}
          scale={chatScaleForWidth(width)}
        />
      ) : (
        <div className="flex min-h-0 flex-1 items-center justify-center p-3 text-center text-sm text-muted-foreground">
          {t("views.multiview.chatTarget.waiting")}
        </div>
      )}
    </div>
  )
}
