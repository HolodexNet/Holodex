import { useId } from "react"
import { cn } from "cn"

import { ChannelAvatar } from "@/components/common/channel-avatar"
import { UsersIcon } from "@/components/icons"
import { cardVariants } from "@/components/ui/card"
import { Chip } from "@/components/ui/chip"
import { Spinner } from "@/components/ui/spinner"
import { useT } from "@/lib/i18n"
import type { ChannelSummary, Video } from "@/lib/types"
import {
  MentionChip,
  MentionLoadError,
  MentionSearch,
  MentionSuggestions,
} from "./mention-parts"
import { useMentionEdit } from "./use-mention-edit"

/** One video's participants. Adding or removing one applies at once. */
export function MentionEditor({
  video,
  onRefused,
}: {
  video: Video
  /** A removal the server turned down, as the mention was someone else's. */
  onRefused?: (channel: ChannelSummary) => void
}) {
  const { t } = useT()
  const fieldId = useId()
  const edit = useMentionEdit(video, onRefused)
  return (
    <section
      className={cn(
        cardVariants({ radius: "2xl", padding: "md" }),
        "grid gap-3"
      )}
    >
      <header className="flex items-center gap-2">
        <UsersIcon className="size-4 text-muted-foreground" />
        <h2 className="text-sm font-semibold">
          <label htmlFor={fieldId}>{t("videoEdit.mentions.title")}</label>
        </h2>
        {edit.busy && <Spinner />}
      </header>
      {edit.failed ? (
        <MentionLoadError edit={edit} />
      ) : (
        <ul className="flex flex-wrap gap-1.5">
          <Chip render={<li />} tone="muted" avatar>
            <ChannelAvatar channel={video.channel} size={24} />
            <span className="max-w-48 truncate">
              {edit.label(video.channel)}
            </span>
            <span className="text-xs text-muted-foreground">
              {t("videoEdit.mentions.host")}
            </span>
          </Chip>
          {edit.mentions.map((channel) => (
            <MentionChip key={channel.id} edit={edit} channel={channel} />
          ))}
        </ul>
      )}
      {edit.canAdd && (
        <MentionSearch
          edit={edit}
          id={fieldId}
          popupClassName="w-(--anchor-width)"
        />
      )}
      <MentionSuggestions edit={edit} />
    </section>
  )
}
