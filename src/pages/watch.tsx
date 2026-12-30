import {
  lazy,
  Suspense,
  useEffect,
  useEffectEvent,
  useMemo,
  useState,
  type CSSProperties,
} from "react"
import { useQuery } from "@tanstack/react-query"
import { useNavigate, useParams, useSearchParams } from "react-router"
import { cn } from "cn"

import { ErrorMessage, StateMessage } from "@/components/common/state-message"
import { InfoIcon } from "@/components/icons"
import { Subtitles } from "@/components/tldex/subtitles"
import { Callout } from "@/components/ui/callout"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import { underlineTabVariants } from "@/components/ui/tabs"
import { ChatPanel } from "@/components/watch/chat-panel"
import { Comments } from "@/components/watch/comments"
import { PLAYER_ELEMENT } from "@/components/watch/playback"
import { PlaylistQueue } from "@/components/watch/playlist-queue"
import { RelatedVideos } from "@/components/watch/related-videos"
import { Setlist } from "@/components/watch/setlist"
import { InfoSkeleton, RelatedSkeleton } from "@/components/watch/skeletons"
import { Timeline } from "@/components/watch/timeline"
import { VideoInfo } from "@/components/watch/video-info"
import { WatchActions } from "@/components/watch/watch-actions"
import { WatchPlayer } from "@/components/watch/watch-player"
import { useDocumentTitle } from "@/hooks/use-document-title"
import { useIsWide } from "@/hooks/use-is-wide"
import { useLatched } from "@/hooks/use-latched"
import { ApiError } from "@/lib/api"
import { useT } from "@/lib/i18n"
import { hasEmbeddedChat } from "@/lib/multiview/chat"
import { isYoutubeId, toMultiviewVideo } from "@/lib/multiview/stream"
import { playlistWatchPath } from "@/lib/playlists/playback"
import { playlistOptions } from "@/lib/playlists/queries"
import type { Video, VideoComment } from "@/lib/types"
import { videoTitle } from "@/lib/video"
import { videoSource } from "@/lib/video-source"
import { parseTimecode } from "@/lib/video-edit/timecode"
import { buildMoments } from "@/lib/watch/moments"
import { useWatchVideo } from "@/lib/watch/queries"
import { playlistNeighbours } from "@/lib/watch/related"
import { useSettings } from "@/stores/settings"
import { useWatch, type ChatKind } from "@/stores/watch"
import { NotFoundPage } from "./not-ready"

const PlaceholderWatch = lazy(
  () => import("@/components/watch/placeholder-watch")
)

/** Room enough for the video with a column beside it. */
const WIDE = 900

type Layout = "phone" | "page" | "theater"
type Tab = "details" | "chat"

const SIDE = "23rem"
const GAP = "1.5rem"
const SCREEN = "(100dvh - var(--header-height) - env(safe-area-inset-top, 0px))"

/** As wide as lets the whole video, its timeline and its title fit on screen. */
const PAGE_WIDTH = `max(56rem, (${SCREEN} - 11.5rem) * 16 / 9 + ${SIDE} + ${GAP})`

/**
 * Worked out here rather than left to the video's shape, so that the chat beside
 * it can be exactly as tall.
 */
function playerHeight(layout: Layout, chatBeside: boolean): string {
  switch (layout) {
    case "phone":
      return `min(100cqw * 9 / 16, ${SCREEN} - 3rem)`
    case "page":
      return `calc((100cqw - ${SIDE} - ${GAP}) * 9 / 16)`
    case "theater":
      return `min(${SCREEN} - 3.75rem, (100cqw - ${chatBeside ? SIDE : "0rem"}) * 9 / 16)`
  }
}

const NO_COMMENTS: VideoComment[] = []

export default function WatchPage() {
  const params = useParams()
  const [search] = useSearchParams()
  // YouTube's own form of address works too, with only the domain changed.
  const id = params.id ?? search.get("v")
  return id ? <Watch id={id} /> : <NotFoundPage />
}

const hasEnded = (video: Video) =>
  video.status === "past" || video.status === "missing"

/**
 * A stream that ends while it is being watched keeps its live chat, instead of
 * having it replaced mid-conversation.
 */
function useChatKind(video: Video | undefined, fresh: boolean): ChatKind {
  const [seenLive, setSeenLive] = useState<string | null>(null)
  if (video && fresh && !hasEnded(video) && seenLive !== video.id)
    setSeenLive(video.id)
  if (!video) return "live"
  return hasEnded(video) && seenLive !== video.id ? "archive" : "live"
}

function usePlaylist(videoId: string) {
  const [search] = useSearchParams()
  const id = Number(search.get("playlist"))
  const valid = Number.isSafeInteger(id) && id > 0
  const query = useQuery({ ...playlistOptions(id), enabled: valid })
  return {
    id: valid ? id : null,
    data: query.data,
    failed: query.isError,
    ...playlistNeighbours(query.data?.videos ?? [], videoId),
  }
}

function useTheaterShortcut(enabled: boolean, toggle: () => void) {
  const press = useEffectEvent((event: KeyboardEvent) => {
    if (!enabled || !event.altKey || event.ctrlKey || event.code !== "KeyT")
      return
    event.preventDefault()
    toggle()
  })
  useEffect(() => {
    const listener = (event: KeyboardEvent) => press(event)
    window.addEventListener("keydown", listener)
    return () => window.removeEventListener("keydown", listener)
  }, [])
}

function toggleTheater() {
  useWatch.getState().toggleTheater()
  window.scrollTo({ top: 0 })
}

function Watch({ id }: { id: string }) {
  const { t } = useT()
  const navigate = useNavigate()
  const [search] = useSearchParams()
  const preferEnglish = useSettings((s) => s.useEnglishName)
  const query = useWatchVideo(id)
  const video = query.data
  const playlist = usePlaylist(id)

  const [page, setPage] = useState<HTMLElement | null>(null)
  const wide = useIsWide(page, WIDE)
  const theater = useWatch((s) => s.theater)
  const [reloads, setReloads] = useState(0)
  const [tab, setTab] = useState<Tab>("details")
  const chatTabSeen = useLatched(tab === "chat")
  const chatKind = useChatKind(video, !query.isPlaceholderData)
  const chatOpen = useWatch((s) => s[chatKind].open)
  const setChatOpen = (open: boolean) =>
    useWatch.getState().setChat(chatKind, { open })

  const comments = video?.comments ?? NO_COMMENTS
  const songs = useMemo(
    () => [...(video?.songs ?? [])].sort((a, b) => a.start - b.start),
    [video?.songs]
  )
  // While a stream runs, its length is still only a plan.
  const duration = video?.status === "past" ? (video.duration ?? 0) : 0
  const moments = useMemo(
    () => buildMoments(comments, songs, duration),
    [comments, songs, duration]
  )

  useDocumentTitle(video && videoTitle(video, preferEnglish))
  useTheaterShortcut(wide, toggleTheater)

  // Without its details a video can still play, unless its id says otherwise.
  const source = video
    ? videoSource(video)
    : id.startsWith("tw:") || (query.isError && isYoutubeId(id))
      ? videoSource({ id })
      : null

  if (video && source?.provider === "external")
    return (
      <Suspense
        fallback={
          <StateMessage icon={<Spinner />} title={t("views.watch.loading")} />
        }
      >
        <PlaceholderWatch key={id} video={video} />
      </Suspense>
    )

  const stream = video && toMultiviewVideo(video)
  const hasChat =
    !!stream &&
    video.type !== "clip" &&
    video.status !== "missing" &&
    hasEmbeddedChat(stream)
  const layout: Layout = !wide ? "phone" : theater ? "theater" : "page"
  const chatBeside = wide && hasChat && chatOpen
  const chatOnly = !wide && hasChat && tab === "chat"
  const reload = () => setReloads((count) => count + 1)

  return (
    <div
      ref={setPage}
      className={cn("w-full", layout === "page" && "px-6 pt-5 pb-16")}
    >
      <div
        className="@container mx-auto w-full"
        style={layout === "page" ? { maxWidth: PAGE_WIDTH } : undefined}
      >
        {/* The player and chat keep their place in here whatever the layout: an
            iframe that moves in the document loads all over again. */}
        <div
          className={cn(
            "[--nav-height:calc(3.5rem+env(safe-area-inset-bottom,0px))] md:[--nav-height:0px]",
            // Not a grid on phones: a sticky player could not leave its row.
            wide
              ? "grid grid-cols-[minmax(0,1fr)_23rem] grid-rows-[auto_1fr]"
              : "flex flex-col",
            layout === "page" && "gap-x-6 gap-y-3"
          )}
          style={
            {
              "--player-height": playerHeight(layout, chatBeside),
            } as CSSProperties
          }
        >
          <div
            className={cn(
              "min-w-0",
              !wide &&
                "z-20 bg-background portrait:sticky portrait:top-[calc(var(--header-height)+env(safe-area-inset-top,0px))]",
              layout === "theater" && !chatBeside && "col-span-2"
            )}
          >
            <div
              id={PLAYER_ELEMENT}
              className={cn(
                "relative h-(--player-height) overflow-hidden bg-black",
                layout === "page"
                  ? "scroll-mt-[calc(var(--header-height)+1.25rem)] rounded-2xl"
                  : "scroll-mt-(--header-height)"
              )}
            >
              {source && source.provider !== "external" && (
                <WatchPlayer
                  key={reloads}
                  source={source}
                  start={parseTimecode(search.get("t") ?? "") ?? undefined}
                  autoplay={playlist.id !== null}
                  onReload={reload}
                  onEnded={() => {
                    if (playlist.id === null || !playlist.next) return
                    void navigate(
                      playlistWatchPath(playlist.next.id, playlist.id),
                      { preventScrollReset: true }
                    )
                  }}
                />
              )}
              {!source && query.isPending && (
                <div className="grid size-full place-items-center text-white">
                  <Spinner className="size-6" />
                </div>
              )}
              {stream && (
                <Subtitles
                  videoId={stream.id}
                  className="text-[max(1.5cqw,1rem)]"
                />
              )}
            </div>
            {!wide && hasChat && <Tabs tab={tab} onChange={setTab} />}
          </div>

          <div
            className={cn(
              "flex min-w-0 flex-col gap-5",
              wide && "col-start-1 row-start-2",
              layout === "phone" && "px-4 pt-3",
              layout === "theater" && "px-6 pt-3 pb-16",
              chatOnly && "hidden"
            )}
          >
            {(songs.length > 0 || moments.length > 0) && duration > 0 && (
              <Timeline
                key={`timeline:${id}`}
                moments={moments}
                songs={songs}
                duration={duration}
              />
            )}
            {video ? (
              <VideoInfo
                key={`info:${id}`}
                video={video}
                actions={
                  <WatchActions
                    video={video}
                    chat={
                      wide && hasChat
                        ? {
                            on: chatOpen,
                            toggle: () => setChatOpen(!chatOpen),
                          }
                        : undefined
                    }
                    theater={
                      wide ? { on: theater, toggle: toggleTheater } : undefined
                    }
                    onReload={reload}
                  />
                }
              />
            ) : query.isPending ? (
              <InfoSkeleton />
            ) : (
              <DetailsMissing
                error={query.error}
                playable={!!source}
                onRetry={() => void query.refetch()}
              />
            )}
            {comments.length > 0 && (
              <Comments
                key={`comments:${id}`}
                videoId={id}
                comments={comments}
                moments={moments}
              />
            )}
          </div>

          <div
            className={cn(
              "flex min-w-0 flex-col",
              wide && "col-start-2",
              wide &&
                (layout === "page" || chatBeside
                  ? "row-span-2 row-start-1"
                  : "row-start-2"),
              layout === "page" && "gap-6"
            )}
          >
            {hasChat && (chatBeside || (!wide && chatTabSeen)) && (
              <ChatPanel
                key={stream.id}
                videoId={id}
                stream={
                  chatKind === "live" && hasEnded(video)
                    ? { ...stream, status: "live" }
                    : stream
                }
                kind={chatKind}
                onClose={wide ? () => setChatOpen(false) : undefined}
                className={cn(
                  layout === "page" &&
                    "h-[max(var(--player-height),28rem)] rounded-2xl border",
                  layout === "theater" &&
                    "h-(--player-height) border-b border-l",
                  layout === "phone" &&
                    "h-[calc(100dvh-var(--header-height)-env(safe-area-inset-top,0px)-var(--player-height)-2.75rem-var(--nav-height)-var(--music-player-height,0px))] min-h-80",
                  !wide && !chatOnly && "hidden"
                )}
              />
            )}
            <aside
              className={cn(
                "flex flex-col gap-6",
                layout === "phone" && "px-4 pt-6 pb-10",
                layout === "theater" && "pt-4 pr-6 pb-16",
                layout === "theater" && chatBeside && "pl-4",
                chatOnly && "hidden"
              )}
            >
              {playlist.id !== null &&
                (playlist.data ? (
                  <PlaylistQueue
                    playlist={playlist.data}
                    index={playlist.index}
                    previous={playlist.previous}
                    next={playlist.next}
                  />
                ) : playlist.failed ? (
                  <Callout>
                    <InfoIcon />
                    {t("playlists.exportFailed")}
                  </Callout>
                ) : (
                  <Skeleton className="h-60 rounded-2xl" />
                ))}
              {video && songs.length > 0 && (
                <Setlist key={`setlist:${id}`} video={video} songs={songs} />
              )}
              {video && !query.isPlaceholderData ? (
                <RelatedVideos key={`related:${id}`} video={video} />
              ) : (
                !query.isError && <RelatedSkeleton />
              )}
            </aside>
          </div>
        </div>
      </div>
    </div>
  )
}

function Tabs({ tab, onChange }: { tab: Tab; onChange: (tab: Tab) => void }) {
  const { t } = useT()
  const tabs: { id: Tab; label: string }[] = [
    { id: "details", label: t("views.watch.details") },
    { id: "chat", label: t("views.multiview.chat") },
  ]
  return (
    <div className="flex border-b">
      {tabs.map(({ id, label }) => (
        <button
          key={id}
          type="button"
          aria-pressed={tab === id}
          className={cn(
            underlineTabVariants({ active: tab === id }),
            "h-11 flex-1 py-0 focus-ring-sm ring-inset"
          )}
          onClick={() => {
            onChange(id)
            window.scrollTo({ top: 0 })
          }}
        >
          {label}
        </button>
      ))}
    </div>
  )
}

function DetailsMissing({
  error,
  playable,
  onRetry,
}: {
  error: unknown
  playable: boolean
  onRetry: () => void
}) {
  const { t } = useT()
  if (!(error instanceof ApiError && error.status === 404))
    return <ErrorMessage error={error} onRetry={onRetry} />
  return (
    <Callout>
      <InfoIcon />
      <div>
        <p className="font-medium">{t("views.watch.notInCatalog")}</p>
        {playable && (
          <p className="text-muted-foreground">
            {t("views.watch.notInCatalogHint")}
          </p>
        )}
      </div>
    </Callout>
  )
}
