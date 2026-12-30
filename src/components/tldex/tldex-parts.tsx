import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type ReactNode,
} from "react"
import { cn } from "cn"

import {
  CaretLeftIcon,
  CaretRightIcon,
  CornersOutIcon,
  GearSixIcon,
  SubtitlesIcon,
} from "@/components/icons"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Spinner } from "@/components/ui/spinner"
import { api } from "@/lib/api"
import { useT } from "@/lib/i18n"
import type { CellId, MultiviewVideo } from "@/lib/multiview/types"
import { parseMessage, showsAuthor, type TlMessage } from "@/lib/tldex/messages"
import { playbackHub } from "@/stores/multiview-playback"
import { useSettings } from "@/stores/settings"
import { useTlSubtitles, useTldex } from "@/stores/tldex"
import { MessageRow } from "./message-row"
import { TlSettingsDialog } from "./settings-dialog"

const HISTORY_PAGE = 20
const ALL_MESSAGES = 100_000
const PINNED_SLACK = 40

export const startMsOf = (video: MultiviewVideo) =>
  video.available_at ? new Date(video.available_at).getTime() : null

export function useCurrentTime(cellId: CellId | null) {
  return useSyncExternalStore(playbackHub.subscribe, () =>
    cellId ? (playbackHub.getStatus(cellId)?.currentTime ?? 0) : 0
  )
}

export function useBlockedNames() {
  const blocked = useTldex((s) => s.blocked)
  return useMemo(() => new Set(blocked), [blocked])
}

/** Fetches recorded messages, oldest first, for either kind of panel. */
export function useTlHistory(video: MultiviewVideo) {
  const lang = useSettings((s) => s.liveTlLang)
  const showVerified = useTldex((s) => s.showVerified)
  const showModerator = useTldex((s) => s.showModerator)
  const showVtuber = useTldex((s) => s.showVtuber)
  const [messages, setMessages] = useState<TlMessage[]>([])
  const [loading, setLoading] = useState(false)
  const [complete, setComplete] = useState(false)
  const startMs = startMsOf(video)
  const oldest = useRef<number | undefined>(undefined)

  const load = useCallback(
    async ({ reset = false, all = false } = {}) => {
      setLoading(true)
      const limit = all ? ALL_MESSAGES : HISTORY_PAGE
      try {
        const rows = await api.chatHistory(video.id, {
          lang,
          verified: showVerified,
          moderator: showModerator,
          vtuber: showVtuber,
          limit,
          before: reset ? undefined : oldest.current,
        })
        const parsed = rows.map((row) => parseMessage(row, startMs))
        setComplete(all || rows.length !== limit)
        setMessages((current) => (reset ? parsed : [...parsed, ...current]))
        if (parsed[0]) oldest.current = parsed[0].timestamp
      } catch (error) {
        console.error(error)
      } finally {
        setLoading(false)
      }
    },
    [video.id, lang, showVerified, showModerator, showVtuber, startMs]
  )

  return { messages, setMessages, loading, complete, load }
}

/** Publishes subtitle lines for the video frame, and takes them down again. */
export function useSubtitleLines(videoId: string, lines: TlMessage[]) {
  const setSubtitles = useTlSubtitles((s) => s.setSubtitles)
  useEffect(() => {
    setSubtitles(videoId, lines)
  }, [videoId, lines, setSubtitles])
  useEffect(() => () => setSubtitles(videoId, []), [videoId, setSubtitles])
}

export function TimeOffset({
  value,
  onChange,
}: {
  value: number
  onChange: (value: number) => void
}) {
  return (
    <>
      <Button
        variant="ghost"
        size="icon-xs"
        title="-2s"
        aria-label="-2s"
        onClick={() => onChange(value - 2)}
      >
        <CaretLeftIcon />
      </Button>
      <input
        type="number"
        aria-label="Offset"
        value={value}
        onChange={(event) => onChange(Number(event.target.value) || 0)}
        className="w-9 [appearance:textfield] rounded-sm bg-muted/60 text-center font-mono text-xs outline-none focus-visible:ring-1 focus-visible:ring-ring [&::-webkit-inner-spin-button]:appearance-none"
      />
      <Button
        variant="ghost"
        size="icon-xs"
        title="+2s"
        aria-label="+2s"
        onClick={() => onChange(value + 2)}
      >
        <CaretRightIcon />
      </Button>
    </>
  )
}

/** The header and body shared by the live and archive panels. */
export function TlFrame({
  className,
  style,
  lang,
  statusColor,
  showSubtitle,
  onToggleSubtitle,
  controls,
  list,
  children,
}: {
  className?: string
  style?: CSSProperties
  lang: string
  statusColor?: string
  showSubtitle: boolean
  onToggleSubtitle: () => void
  controls?: ReactNode
  /** Renders the messages; `expanded` when in the enlarged dialog. */
  list: (expanded: boolean) => ReactNode
  children?: ReactNode
}) {
  const { t } = useT()
  const [expanded, setExpanded] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)

  return (
    <div
      className={cn(
        "relative flex min-h-0 flex-col border-y bg-card text-sm",
        className
      )}
      style={style}
    >
      <div className="flex shrink-0 items-center justify-between gap-1 px-2 py-0.5 text-xs">
        <span className={cn("font-medium whitespace-nowrap", statusColor)}>
          TLdex [{lang}]
        </span>
        <span className="flex items-center gap-0.5">
          {controls}
          <Button
            variant="ghost"
            size="icon-xs"
            aria-pressed={showSubtitle}
            title={t("views.watch.chat.showSubtitle")}
            aria-label={t("views.watch.chat.showSubtitle")}
            className={cn(showSubtitle && "text-primary")}
            onClick={onToggleSubtitle}
          >
            <SubtitlesIcon />
          </Button>
          <Button
            variant="ghost"
            size="icon-xs"
            title={t("views.watch.chat.expandTL")}
            aria-label={t("views.watch.chat.expandTL")}
            onClick={() => setExpanded(true)}
          >
            <CornersOutIcon />
          </Button>
          <Button
            variant="ghost"
            size="icon-xs"
            title={t("views.watch.chat.TLSettingsTitle")}
            aria-label={t("views.watch.chat.TLSettingsTitle")}
            onClick={() => setSettingsOpen(true)}
          >
            <GearSixIcon />
          </Button>
        </span>
      </div>
      {!expanded && list(false)}
      {children}
      <Dialog open={expanded} onOpenChange={setExpanded}>
        <DialogContent className="flex h-[80vh] flex-col sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>TLdex [{lang}]</DialogTitle>
          </DialogHeader>
          {expanded && list(true)}
        </DialogContent>
      </Dialog>
      <TlSettingsDialog open={settingsOpen} onOpenChange={setSettingsOpen} />
    </div>
  )
}

export function HistoryControls({
  loading,
  complete,
  blockedCount,
  onMore,
  onAll,
}: {
  loading: boolean
  complete: boolean
  blockedCount: number
  onMore: () => void
  onAll?: () => void
}) {
  const { t } = useT()
  return (
    <div className="flex flex-col items-center gap-0.5 py-1 text-xs">
      {loading ? (
        <Spinner />
      ) : (
        <Button variant="ghost" size="xs" disabled={complete} onClick={onMore}>
          {complete
            ? t("views.watch.chat.tlStart")
            : t("component.description.showMore")}
        </Button>
      )}
      {blockedCount > 0 && (
        <span className="text-muted-foreground">
          {t("views.multiview.tlBlockedCount", [blockedCount])}
        </span>
      )}
      {onAll && !complete && !loading && (
        <Button variant="ghost" size="xs" onClick={onAll}>
          {t("views.multiview.tlLoadAll")}
        </Button>
      )}
    </div>
  )
}

export function MessageList({
  messages,
  activeIndex,
  stickToEnd = false,
  fontSize,
  loading,
  before,
  onSeek,
}: {
  messages: TlMessage[]
  activeIndex?: number
  stickToEnd?: boolean
  fontSize: number
  loading: boolean
  before?: ReactNode
  onSeek?: (message: TlMessage) => void
}) {
  const { t } = useT()
  const container = useRef<HTMLDivElement>(null)
  const content = useRef<HTMLDivElement>(null)
  const activeRow = useRef<HTMLDivElement>(null)
  const pinned = useRef(true)

  /** Where the list belongs: at its end, or with the active line centred. */
  const targetTop = useCallback(() => {
    const node = container.current
    if (!node) return null
    const end = node.scrollHeight - node.clientHeight
    if (stickToEnd) return end
    const row = activeRow.current
    if (!row) return null
    const centred = row.offsetTop - node.clientHeight / 2 + row.clientHeight
    return Math.max(0, Math.min(centred, end))
  }, [stickToEnd])

  const follow = useCallback(() => {
    const top = targetTop()
    if (top === null || !container.current) return
    container.current.scrollTop = top
    pinned.current = true
  }, [targetTop])

  // Follows new messages, unless the reader has scrolled up to read older ones.
  useLayoutEffect(() => {
    if (stickToEnd && pinned.current) follow()
  }, [messages, stickToEnd, follow])

  useLayoutEffect(() => {
    if (!stickToEnd) follow()
  }, [activeIndex, stickToEnd, follow])

  // Rows count as one line until the browser renders them, so the effects above
  // can land short of the target.
  useLayoutEffect(() => {
    if (!container.current || !content.current) return
    const observer = new ResizeObserver(() => {
      if (pinned.current) follow()
    })
    observer.observe(container.current)
    observer.observe(content.current)
    return () => observer.disconnect()
  }, [follow])

  return (
    <div
      ref={container}
      className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pb-1 leading-[1.35]"
      style={{ fontSize }}
      onScroll={(event) => {
        const top = targetTop()
        pinned.current =
          top !== null &&
          Math.abs(top - event.currentTarget.scrollTop) < PINNED_SLACK
      }}
    >
      <div ref={content}>
        {before}
        {!messages.length && !loading && (
          <p className="p-3 text-center text-muted-foreground">
            {t("views.multiview.tlEmpty")}
          </p>
        )}
        {messages.map((message, index) => (
          <MessageRow
            key={message.key}
            ref={index === activeIndex ? activeRow : undefined}
            message={message}
            withAuthor={showsAuthor(messages, index)}
            active={index === activeIndex}
            onSeek={onSeek}
          />
        ))}
      </div>
    </div>
  )
}
