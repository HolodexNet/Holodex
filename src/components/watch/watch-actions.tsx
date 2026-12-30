import type { ReactNode } from "react"
import { Link } from "react-router"
import { cn } from "cn"
import { toast } from "sonner"

import {
  ArrowClockwiseIcon,
  ArrowsOutLineHorizontalIcon,
  ChatbubblesIcon,
  LinkIcon,
  PlaylistIcon,
  SquaresFourIcon,
  ThumbsUpIcon,
} from "@/components/icons"
import { PlaylistMenuItems } from "@/components/playlist/playlist-menu-items"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { VideoMenu } from "@/components/video/video-menu"
import { useT } from "@/lib/i18n"
import { singleVideoPath } from "@/lib/multiview/codec"
import { toMultiviewVideo } from "@/lib/multiview/stream"
import { isSavable } from "@/lib/playlists/edits"
import { extensionDetected } from "@/lib/tlclient/relay"
import type { Video } from "@/lib/types"
import { watchPath } from "@/lib/video"
import { videoSource } from "@/lib/video-source"
import { PLAYER_ELEMENT, position } from "./playback"

/** The Holodex+ extension listens for this inside the player's frame. */
function sendLike() {
  document
    .querySelector<HTMLIFrameElement>(`#${PLAYER_ELEMENT} iframe`)
    ?.contentWindow?.postMessage(
      { event: "likeVideo" },
      "https://www.youtube.com"
    )
}

interface Toggle {
  on: boolean
  toggle: () => void
}

export function WatchActions({
  video,
  chat,
  theater,
  onReload,
}: {
  video: Video
  /** Left out where the chat has a tab of its own, or there is none. */
  chat?: Toggle
  /** Left out where there is no room for it to make a difference. */
  theater?: Toggle
  onReload: () => void
}) {
  const { t } = useT()
  const stream = toMultiviewVideo(video)
  const canLike =
    extensionDetected() && videoSource(video).provider === "youtube"

  const share = async () => {
    const seconds = video.status === "live" ? 0 : Math.floor(position())
    const url = `${window.location.origin}${watchPath(video.id)}`
    try {
      await navigator.clipboard.writeText(
        seconds > 0 ? `${url}?t=${seconds}` : url
      )
      toast.success(t("component.videoCard.copiedToClipboard"))
    } catch {
      toast.error(t("component.videoCard.copyFailed"))
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-1">
      {chat && (
        <Button variant="secondary" className="mr-1" onClick={chat.toggle}>
          <ChatbubblesIcon data-icon="inline-start" />
          {t(chat.on ? "views.watch.hideChat" : "views.watch.showChat")}
        </Button>
      )}
      {theater && (
        <Action
          label={t("views.watch.theaterMode")}
          on={theater.on}
          onClick={theater.toggle}
        >
          <ArrowsOutLineHorizontalIcon />
        </Action>
      )}
      {canLike && (
        <Action label={t("views.watch.likeOnYoutube")} onClick={sendLike}>
          <ThumbsUpIcon />
        </Action>
      )}
      {isSavable(video) && (
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                variant="ghost"
                size="icon"
                className="[&_svg]:size-5"
                aria-label={t("musicdex.playlists.addToPlaylist")}
                title={t("musicdex.playlists.addToPlaylist")}
              />
            }
          >
            <PlaylistIcon />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-60">
            <PlaylistMenuItems videos={[video]} toggle />
          </DropdownMenuContent>
        </DropdownMenu>
      )}
      {stream && (
        <Button
          variant="ghost"
          size="icon"
          className="[&_svg]:size-5"
          nativeButton={false}
          aria-label={t("component.mainNav.multiview")}
          title={t("component.mainNav.multiview")}
          render={<Link to={singleVideoPath(stream)} />}
        >
          <SquaresFourIcon />
        </Button>
      )}
      <Action
        label={t(
          video.status === "live"
            ? "component.videoCard.copyLink"
            : "views.multiview.sync.shareAtTime"
        )}
        onClick={() => void share()}
      >
        <LinkIcon />
      </Action>
      <VideoMenu video={video} className="size-9">
        <DropdownMenuItem onClick={onReload}>
          <ArrowClockwiseIcon className="text-muted-foreground" />
          {t("views.watch.reloadPlayer")}
        </DropdownMenuItem>
      </VideoMenu>
    </div>
  )
}

function Action({
  label,
  on,
  onClick,
  children,
}: {
  label: string
  /** For buttons that switch something on and off. */
  on?: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <Button
      variant="ghost"
      size="icon"
      className={cn("[&_svg]:size-5", on && "text-brand hover:text-brand")}
      aria-label={label}
      aria-pressed={on}
      title={label}
      onClick={onClick}
    >
      {children}
    </Button>
  )
}
