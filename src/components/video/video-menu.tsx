import { Fragment, type ReactNode } from "react"
import { Link, useNavigate } from "react-router"
import { toast } from "sonner"

import {
  CalendarBlankIcon,
  CalendarPlusIcon,
  CheckIcon,
  DotsThreeVerticalIcon,
  EyeIcon,
  EyeSlashIcon,
  KeyboardIcon,
  LinkIcon,
  LogoTwitchIcon,
  ArrowSquareOutIcon,
  NotePencilIcon,
  PlaylistIcon,
  TrashIcon,
  UserIcon,
  SquaresFourIcon,
} from "@/components/icons"
import { PlaylistMenuItems } from "@/components/playlist/playlist-menu-items"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { useT } from "@/lib/i18n"
import { singleVideoPath } from "@/lib/multiview/codec"
import { toMultiviewVideo } from "@/lib/multiview/stream"
import { can } from "@/lib/permissions"
import { isPlaceholderEntry, placeholderPath } from "@/lib/placeholder-entry"
import { isSavable } from "@/lib/playlists/edits"
import {
  availableVideoActions,
  videoActionIssue,
} from "@/lib/selection-actions"
import type { Video } from "@/lib/types"
import { videoTitle, watchPath } from "@/lib/video"
import { editPath } from "@/lib/video-edit/routes"
import { isVideoPlaceholder, videoSource } from "@/lib/video-source"
import { useSettings } from "@/stores/settings"
import { useAuth } from "@/stores/auth"
import { useSelectionAction } from "@/stores/selection-action"
import { useSelection, useSelectionScopes } from "@/stores/selection"
import { useSelectionScope } from "@/components/selection/selection-scope"
import { QuickEditItem, canQuickEdit } from "@/components/video-edit/quick-edit"
import { ReportItem } from "./report"

/** `YYYYMMDDTHHmmssZ`, the UTC timestamp format calendar links expect. */
const calendarStamp = (date: Date) =>
  date.toISOString().replace(/[-:]|\.\d{3}/g, "")

const menuClassName =
  "w-60 max-w-[calc(100vw-1rem)] p-1.5 [&_[role=menuitem]]:rounded-lg"

function googleCalendarUrl(video: Video, title: string): string {
  const start = new Date(
    video.start_scheduled ?? video.available_at ?? Date.now()
  )
  const end = new Date(start.getTime() + (video.duration || 3600) * 1000)
  const link = videoSource(video).url ?? ""
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: title,
    dates: `${calendarStamp(start)}/${calendarStamp(end)}`,
    details: link,
  })
  return `https://www.google.com/calendar/render?${params}`
}

export function VideoMenu({
  video,
  children,
  className,
  open,
  onOpenChange,
}: {
  video: Video
  /** Items for where the video is shown, placed above the rest. */
  children?: ReactNode
  className?: string
  /** Lets a parent (e.g. a right-click on the card) open the menu. */
  open?: boolean
  onOpenChange?: (open: boolean) => void
}) {
  const { t } = useT()
  const user = useAuth((state) => state.user)
  const scope = useSelectionScope()
  const selecting = useSelection((state) => state.selecting)
  const navigate = useNavigate()
  const preferEnglish = useSettings((s) => s.useEnglishName)
  const isBlocked = useSettings((s) =>
    s.blockedChannels.some((c) => c.id === video.channel.id)
  )
  const toggleBlocked = useSettings((s) => s.toggleBlocked)
  const isPlaceholder = isVideoPlaceholder(video)
  const source = videoSource(video)
  const multiviewStream = toMultiviewVideo(video)
  const title = videoTitle(video, preferEnglish)
  // Group-only actions belong in the selection tray, not on a single video, and
  // the editor covers mentions and topics better than a bulk dialog of one.
  const editActions = availableVideoActions(user)
    .filter(
      (action) =>
        action.id !== "copy-links" &&
        action.id !== "add-mentions" &&
        action.id !== "set-topic"
    )
    .filter((action) => !videoActionIssue(action, [video]))
  const canSelect = scope && !selecting
  // One "Edit video" entry: a plain link to the editor when that's all there is,
  // otherwise a single submenu holding quick edit, the editor, and the rest.
  const editSubmenu = !!user && (canQuickEdit(user) || editActions.length > 0)

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(
        `${window.location.origin}${watchPath(video.id)}`
      )
      toast.success(t("component.videoCard.copiedToClipboard"))
    } catch {
      toast.error(t("component.videoCard.copyFailed"))
    }
  }

  return (
    <DropdownMenu open={open} onOpenChange={onOpenChange}>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            size="icon-sm"
            className={className}
            aria-label={t("component.videoCard.moreActions")}
          />
        }
      >
        <DotsThreeVerticalIcon className="size-5" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" sideOffset={6} className={menuClassName}>
        {children && (
          <>
            {children}
            <DropdownMenuSeparator className="mx-1.5" />
          </>
        )}
        {!isPlaceholder && source.url && (
          <DropdownMenuItem
            render={
              <a href={source.url!} target="_blank" rel="noopener noreferrer" />
            }
          >
            {source.provider === "twitch" ? (
              <LogoTwitchIcon className="text-muted-foreground" />
            ) : source.provider === "youtube" ? (
              <ArrowSquareOutIcon className="text-muted-foreground" />
            ) : (
              <ArrowSquareOutIcon className="text-muted-foreground" />
            )}
            {source.provider === "youtube"
              ? t("views.settings.redirectModeLabel")
              : source.provider === "twitch"
                ? t("component.videoCard.openOnPlatform", {
                    platform: "Twitch",
                  })
                : t("component.placeholderVideo.streamPageBtn")}
          </DropdownMenuItem>
        )}
        {!isPlaceholder && (
          <DropdownMenuItem onClick={copyLink}>
            <LinkIcon className="text-muted-foreground" />
            {t("component.videoCard.copyLink")}
          </DropdownMenuItem>
        )}
        {isSavable(video) && (
          <DropdownMenuSub>
            <DropdownMenuSubTrigger className="gap-2.5 [&>svg]:text-muted-foreground">
              <PlaylistIcon />
              {t("musicdex.playlists.addToPlaylist")}
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent
              className={menuClassName}
              sideOffset={6}
              alignOffset={-6}
            >
              <PlaylistMenuItems videos={[video]} toggle />
            </DropdownMenuSubContent>
          </DropdownMenuSub>
        )}
        {video.status === "upcoming" && (
          <DropdownMenuItem
            render={
              <a
                href={googleCalendarUrl(video, title)}
                target="_blank"
                rel="noopener noreferrer"
              />
            }
          >
            <CalendarBlankIcon className="text-muted-foreground" />
            {t("component.videoCard.googleCalendar")}
          </DropdownMenuItem>
        )}
        {multiviewStream && (
          <DropdownMenuItem
            onClick={() => navigate(singleVideoPath(multiviewStream))}
          >
            <SquaresFourIcon className="text-muted-foreground" />
            {t("component.mainNav.multiview")}
          </DropdownMenuItem>
        )}
        {user && (video.status === "live" || video.status === "upcoming") && (
          <DropdownMenuItem
            render={
              <Link
                to={`/tlclient?${new URLSearchParams({ video: video.id })}`}
              />
            }
          >
            <KeyboardIcon className="text-muted-foreground" />
            {t("component.videoCard.openClient")}
          </DropdownMenuItem>
        )}
        <DropdownMenuItem
          onClick={() => navigate(`/channel/${video.channel.id}`)}
        >
          <UserIcon className="text-muted-foreground" />
          {t("component.videoCard.viewChannel")}
        </DropdownMenuItem>
        {(canSelect || user) && <DropdownMenuSeparator className="mx-1.5" />}
        {canSelect && (
          <DropdownMenuItem
            onClick={() => {
              useSelectionScopes.getState().activate(scope.id)
              useSelection.getState().enter({ video, scope: scope.id })
            }}
          >
            <CheckIcon className="text-muted-foreground" />
            {t("selection.startHere")}
          </DropdownMenuItem>
        )}
        {user && !editSubmenu && (
          <DropdownMenuItem render={<Link to={editPath(video.id)} />}>
            <NotePencilIcon className="text-muted-foreground" />
            {t("component.videoCard.editVideo")}
          </DropdownMenuItem>
        )}
        {editSubmenu && (
          <DropdownMenuSub>
            <DropdownMenuSubTrigger className="gap-2.5 [&>svg]:text-muted-foreground">
              <NotePencilIcon />
              {t("component.videoCard.editVideo")}
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent
              className={menuClassName}
              sideOffset={6}
              alignOffset={-6}
            >
              {isPlaceholderEntry(video) && can(user, "placeholder.write") && (
                <DropdownMenuItem
                  render={<Link to={placeholderPath({ id: video.id })} />}
                >
                  <CalendarPlusIcon className="text-muted-foreground" />
                  {t("placeholderForm.edit")}
                </DropdownMenuItem>
              )}
              <QuickEditItem video={video} />
              <DropdownMenuItem render={<Link to={editPath(video.id)} />}>
                <NotePencilIcon className="text-muted-foreground" />
                {t("videoEdit.quick.openEditor")}
              </DropdownMenuItem>
              {editActions.length > 0 && (
                <DropdownMenuSeparator className="mx-1.5" />
              )}
              {editActions.map((action, index) => {
                const destructive =
                  "destructive" in action && action.destructive
                const previous = editActions[index - 1]
                const Icon =
                  action.id === "dissociate-video"
                    ? LinkIcon
                    : action.id === "dissociate-channel"
                      ? UserIcon
                      : TrashIcon

                return (
                  <Fragment key={action.id}>
                    {destructive &&
                      previous &&
                      !("destructive" in previous && previous.destructive) && (
                        <DropdownMenuSeparator className="mx-1.5" />
                      )}
                    <DropdownMenuItem
                      variant={destructive ? "destructive" : "default"}
                      onClick={() =>
                        useSelectionAction
                          .getState()
                          .open([{ video, token: "" }], action.id)
                      }
                    >
                      <Icon
                        className={
                          destructive ? undefined : "text-muted-foreground"
                        }
                      />
                      {t(action.label)}
                    </DropdownMenuItem>
                  </Fragment>
                )
              })}
            </DropdownMenuSubContent>
          </DropdownMenuSub>
        )}
        <DropdownMenuSeparator className="mx-1.5" />
        <DropdownMenuItem onClick={() => toggleBlocked(video.channel)}>
          {isBlocked ? (
            <EyeIcon className="text-muted-foreground" />
          ) : (
            <EyeSlashIcon className="text-muted-foreground" />
          )}
          {isBlocked
            ? t("component.videoCard.unblockChannel")
            : t("component.videoCard.blockChannel")}
        </DropdownMenuItem>
        <ReportItem video={video} />
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
