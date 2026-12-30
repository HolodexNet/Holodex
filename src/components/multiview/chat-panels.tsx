import {
  lazy,
  Suspense,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react"
import { Link } from "react-router"
import { cn } from "cn"

import { Spinner } from "@/components/ui/spinner"
import { useT } from "@/lib/i18n"
import {
  hasEmbeddedChat,
  twitchChatUrl,
  youtubeChatUrl,
} from "@/lib/multiview/chat"
import type { CellId, MultiviewVideo } from "@/lib/multiview/types"
import type { TlVideoUpdate } from "@/lib/tldex/messages"
import { useResolvedMode } from "@/lib/theme/use-theme"
import { playbackHub } from "@/stores/multiview-playback"
import { useTldex } from "@/stores/tldex"

/** Translations pull in the socket client, so they load the first time asked. */
const TlPanel = lazy(() => import("./tl-panel"))

/** Set by the Holodex+ extension when it has made replay chat available. */
declare global {
  interface Window {
    ARCHIVE_CHAT_OVERRIDE?: boolean
    HOLODEX_PLUS_INSTALLED_V3?: boolean
  }
}

/** A stream's chat, its translations, or both, filling whatever holds them. */
export function ChatPanels({
  video,
  sourceCellId,
  showChat,
  showTl,
  scale = 1,
  onVideoUpdate,
}: {
  video: MultiviewVideo
  sourceCellId: CellId | null
  showChat: boolean
  showTl: boolean
  scale?: number
  /** News of the stream itself, which only the translation room brings. */
  onVideoUpdate?: (update: TlVideoUpdate) => void
}) {
  const stickBottom = useTldex((s) => s.stickBottom)
  const windowSize = useTldex((s) => s.windowSize)
  // Once loaded, a chat stays mounted while hidden: turning the panel back on
  // should not make the viewer sit through the iframe reloading.
  const [chatLoaded, setChatLoaded] = useState(showChat)
  if (showChat && !chatLoaded) setChatLoaded(true)

  const tlHeight = !showChat
    ? "100%"
    : windowSize > 0
      ? `${windowSize}%`
      : "250px"

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {showTl && (
        <Suspense
          fallback={
            <div className="flex flex-1 items-center justify-center">
              <Spinner />
            </div>
          }
        >
          <TlPanel
            key={video.id}
            video={video}
            sourceCellId={sourceCellId}
            onVideoUpdate={onVideoUpdate}
            className={cn("shrink-0", stickBottom && "order-2")}
            style={{ height: tlHeight }}
          />
        </Suspense>
      )}
      {chatLoaded && (
        <div className={cn("relative min-h-0 flex-1", !showChat && "hidden")}>
          <EmbeddedChat
            key={video.id}
            video={video}
            sourceCellId={sourceCellId}
            scale={scale}
          />
        </div>
      )}
    </div>
  )
}

function EmbeddedChat({
  video,
  sourceCellId,
  scale,
}: {
  video: MultiviewVideo
  sourceCellId: CellId | null
  scale: number
}) {
  const { t } = useT()
  const dark = useResolvedMode() === "dark"
  const hostname = window.location.hostname

  const scaled =
    scale === 1
      ? undefined
      : {
          transform: `scale(${scale})`,
          transformOrigin: "top left",
          width: `${100 / scale}%`,
          height: `${100 / scale}%`,
        }

  if (!hasEmbeddedChat(video)) {
    return (
      <div className="flex size-full items-center justify-center p-3 text-center text-sm text-muted-foreground">
        {t("views.multiview.noVodChat")}
      </div>
    )
  }
  if (video.source.provider === "twitch") {
    return (
      <iframe
        title={t("views.multiview.chat")}
        src={twitchChatUrl(video.source.channel!, hostname, dark)}
        style={scaled}
        className="absolute inset-0 size-full border-0"
      />
    )
  }
  if (video.status === "past" && !window.ARCHIVE_CHAT_OVERRIDE) {
    const [before, after] = t("views.watch.chat.archiveNeedExtension").split(
      "{0}"
    )
    return (
      <p className="p-4 text-sm text-muted-foreground">
        {before}
        <Link to="/extension" className="text-complement hover:underline">
          Holodex+
        </Link>
        {after}
      </p>
    )
  }
  return (
    <YoutubeChat
      video={video}
      dark={dark}
      hostname={hostname}
      sourceCellId={sourceCellId}
      style={scaled}
    />
  )
}

function YoutubeChat({
  video,
  dark,
  hostname,
  sourceCellId,
  style,
}: {
  video: MultiviewVideo
  dark: boolean
  hostname: string
  sourceCellId: CellId | null
  style?: React.CSSProperties
}) {
  const { t } = useT()
  const frame = useRef<HTMLIFrameElement>(null)
  const src = useMemo(
    () =>
      youtubeChatUrl(video, {
        hostname,
        dark,
        extensionV3: !!window.HOLODEX_PLUS_INSTALLED_V3,
      }),
    // Only the identity and state of the stream change the address; a change in
    // metadata must not make the chat reload.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [video.id, video.status, video.channel.id, hostname, dark]
  )
  const currentTime = useSyncExternalStore(playbackHub.subscribe, () =>
    sourceCellId ? (playbackHub.getStatus(sourceCellId)?.currentTime ?? 0) : 0
  )

  // Replay chat follows the video only if told where it is.
  useEffect(() => {
    if (video.status !== "past") return
    frame.current?.contentWindow?.postMessage(
      { "yt-player-video-progress": currentTime },
      "*"
    )
  }, [currentTime, video.status])

  return (
    <>
      <span className="absolute top-1/2 left-1/2 -translate-1/2 text-sm text-muted-foreground">
        {t("views.watch.chat.loading")}
      </span>
      <iframe
        ref={frame}
        title={t("views.multiview.chat")}
        src={src}
        style={style}
        className="absolute inset-0 size-full border-0"
      />
    </>
  )
}
