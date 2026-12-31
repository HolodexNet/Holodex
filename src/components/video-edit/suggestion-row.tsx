import { cn } from "cn"

import { ChannelAvatar } from "@/components/common/channel-avatar"
import { PlusIcon } from "@/components/icons"
import { Chip } from "@/components/ui/chip"
import { useT } from "@/lib/i18n"
import type { ChannelSummary } from "@/lib/types"

/** Likely answers, one click each. */
export function SuggestionRow({
  items,
  className,
}: {
  items: {
    key: string
    label: string
    /** Someone to add, where a topic would replace the one there is. */
    channel?: ChannelSummary
    onPick: () => void
  }[]
  className?: string
}) {
  const { t } = useT()
  if (!items.length) return null
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="mr-0.5 text-xs text-muted-foreground">
        {t("videoEdit.suggested")}
      </span>
      {items.map(({ key, label, channel, onPick }) => (
        <Chip
          key={key}
          size="sm"
          avatar={!!channel}
          className={cn(
            "border-dashed text-muted-foreground hover:bg-muted hover:text-foreground",
            className
          )}
          render={<button type="button" />}
          aria-label={channel && t("videoEdit.mentions.add", { name: label })}
          onClick={onPick}
        >
          {channel && <ChannelAvatar channel={channel} size={16} />}
          <span className="max-w-40 truncate">{label}</span>
          {channel && <PlusIcon className="size-3 shrink-0" />}
        </Chip>
      ))}
    </div>
  )
}
