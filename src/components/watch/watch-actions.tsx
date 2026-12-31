import { lazy, useState, type ReactNode } from "react"
import { Link } from "react-router"
import { cn } from "cn"
import { toast } from "sonner"

import { LazyDialogBody } from "@/components/common/lazy-dialog-body"
import {
  ArrowClockwiseIcon,
  ArrowsOutLineHorizontalIcon,
  ChatbubblesIcon,
  LinkIcon,
  MusicNotesFillIcon,
  PlaylistIcon,
  SquaresFourIcon,
  ThumbsUpIcon,
} from "@/components/icons"
import { PlaylistMenuItems } from "@/components/playlist/playlist-menu-items"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog"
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
import { can } from "@/lib/permissions"
import { isSavable } from "@/lib/playlists/edits"
import { extensionDetected } from "@/lib/tlclient/relay"
import type { Video } from "@/lib/types"
import { watchPath } from "@/lib/video"
import { canQuickLabelSong } from "@/lib/video-edit/routes"
import { videoSource } from "@/lib/video-source"
import { useAuth } from "@/stores/auth"
import { PLAYER_ELEMENT, position } from "./playback"

const QuickSongForm = lazy(() => import("./quick-song-form"))

function QuickSongButton({ video }: { video: Video }) {
  const { t } = useT()
  const user = useAuth((state) => state.user)
  const [open, setOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  if (!user || !can(user, "song.add")) return null
  const label =
    Number(video.songs?.length ?? video.songcount) > 0
      ? t("views.watch.editSong")
      : t("videoEdit.songs.add")
  return (
    <Dialog open={open} onOpenChange={(next) => !saving && setOpen(next)}>
      <DialogTrigger
        render={
          <Button
            variant="secondary"
            className="mr-1 bg-brand/10 text-brand hover:bg-brand/20"
          />
        }
      >
        <MusicNotesFillIcon data-icon="inline-start" />
        {label}
      </DialogTrigger>
      <DialogContent
        showCloseButton={!saving}
        className="max-h-[calc(100dvh-2rem)] grid-cols-[minmax(0,1fr)] gap-0 overflow-y-auto p-0 shadow-2xl sm:max-w-md"
      >
        <LazyDialogBody>
          <QuickSongForm
            key={user.id}
            video={video}
            user={user}
            saving={saving}
            setSaving={setSaving}
            onClose={() => setOpen(false)}
          />
        </LazyDialogBody>
      </DialogContent>
    </Dialog>
  )
}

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
      {canQuickLabelSong(video) && (
        <QuickSongButton key={video.id} video={video} />
      )}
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
