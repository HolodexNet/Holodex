import { Link } from "react-router"

import { ChannelAvatar } from "@/components/common/channel-avatar"
import { ImageLightbox } from "@/components/common/image-lightbox"
import {
  ArrowSquareOutIcon,
  LogoYoutubeIcon,
  PencilSimpleIcon,
} from "@/components/icons"
import { DeletePlaceholder } from "@/components/placeholder/delete-placeholder"
import { Button } from "@/components/ui/button"
import { DialogFooter } from "@/components/ui/dialog"
import { useT } from "@/lib/i18n"
import { can } from "@/lib/permissions"
import { isPlaceholderEntry, placeholderPath } from "@/lib/placeholder-entry"
import type { Video } from "@/lib/types"
import { channelName, videoTitle } from "@/lib/video"
import { useAuth } from "@/stores/auth"
import { useSettings } from "@/stores/settings"

export function PlaceholderDetails({
  video,
  image,
  onImageError,
  onDeleted,
}: {
  video: Video
  image: string | null
  onImageError: () => void
  onDeleted: () => void
}) {
  const { t } = useT()
  const preferEnglish = useSettings((s) => s.useEnglishName)
  const canManage =
    useAuth((s) => can(s.user, "placeholder.write")) &&
    isPlaceholderEntry(video)
  const credits = video.credits
  const scheduled = video.placeholderType === "scheduled-yt-stream"

  const creditLines = [
    credits?.discord?.user &&
      t("component.placeholderVideo.discordCredit", [
        credits.discord.user,
        "Discord",
      ]),
    credits?.datasource?.name &&
      t("component.placeholderVideo.datasourceCredit", [
        credits.datasource.name,
      ]),
    credits?.bot?.name &&
      t("component.placeholderVideo.botCredit", [
        credits.bot.name,
        credits.bot.user ?? "",
      ]),
    credits?.editor?.name &&
      t("component.placeholderVideo.editorCredit", [credits.editor.name]),
  ].filter((line): line is string => !!line)

  return (
    <>
      {image && (
        <ImageLightbox
          src={image}
          title={videoTitle(video, preferEnglish)}
          onError={onImageError}
          className="aspect-video max-h-[50dvh] bg-muted"
        />
      )}

      <div className="flex items-center gap-3">
        <ChannelAvatar channel={video.channel} size={40} />
        <div className="min-w-0">
          <div className="truncate font-medium">
            {channelName(video.channel, preferEnglish)}
          </div>
          {video.channel.org && (
            <div className="truncate text-muted-foreground">
              {video.channel.org}
            </div>
          )}
        </div>
      </div>

      {video.certainty !== "certain" && (
        <p className="text-muted-foreground">
          {t("component.videoCard.uncertainPlaceholder")}
        </p>
      )}

      {creditLines.length > 0 && (
        <div className="text-xs text-muted-foreground">
          <div>{t("component.placeholderVideo.creditTitleText")}</div>
          {creditLines.map((line) => (
            <div key={line}>{line}</div>
          ))}
        </div>
      )}

      {(video.link || canManage) && (
        <DialogFooter>
          {canManage && (
            <div className="flex gap-2 *:flex-1 sm:mr-auto">
              <Button
                variant="outline"
                nativeButton={false}
                render={<Link to={placeholderPath({ id: video.id })} />}
              >
                <PencilSimpleIcon data-icon="inline-start" />
                {t("component.videoCard.edit")}
              </Button>
              {video.type === "placeholder" && (
                <DeletePlaceholder video={video} onDeleted={onDeleted} />
              )}
            </div>
          )}
          {video.link && (
            <Button
              nativeButton={false}
              render={
                <a
                  href={video.link}
                  target="_blank"
                  rel="noopener noreferrer"
                />
              }
            >
              {scheduled ? (
                <LogoYoutubeIcon data-icon="inline-start" />
              ) : (
                <ArrowSquareOutIcon data-icon="inline-start" />
              )}
              {scheduled
                ? t("component.placeholderVideo.scheduledEvent")
                : video.placeholderType === "external-stream"
                  ? t("component.placeholderVideo.streamPageBtn")
                  : t("component.placeholderVideo.eventPageBtn")}
            </Button>
          )}
        </DialogFooter>
      )}
    </>
  )
}
