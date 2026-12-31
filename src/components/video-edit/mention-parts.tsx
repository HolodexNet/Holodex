import { useRef } from "react"
import { cn } from "cn"

import { ChannelAvatar } from "@/components/common/channel-avatar"
import { LockSimpleIcon, XIcon } from "@/components/icons"
import { Button } from "@/components/ui/button"
import { Chip } from "@/components/ui/chip"
import { useT } from "@/lib/i18n"
import type { ChannelSummary } from "@/lib/types"
import { isComposingKey } from "@/lib/video-edit/field"
import { SuggestField } from "./suggest-field"
import { SuggestionRow } from "./suggestion-row"
import type { MentionEdit } from "./use-mention-edit"

export function MentionChip({
  edit,
  channel,
  tone,
}: {
  edit: MentionEdit
  channel: ChannelSummary
  tone?: "outline" | "card"
}) {
  const { t } = useT()
  const name = edit.label(channel)
  const removing = edit.isRemoving(channel)
  const locked = edit.isLocked(channel)
  const removable = edit.canAdd && !locked
  return (
    <Chip
      render={<li />}
      tone={tone}
      avatar
      className={cn(removable && "pr-1", removing && "opacity-50")}
    >
      <ChannelAvatar channel={channel} size={24} />
      <span className="max-w-48 truncate">{name}</span>
      {locked && (
        <LockSimpleIcon
          className="size-3.5 text-muted-foreground"
          aria-label={t("videoEdit.mentions.notYours")}
        />
      )}
      {removable && (
        <Button
          variant="ghost"
          size="icon-xs"
          className="text-muted-foreground"
          disabled={removing}
          aria-label={t("videoEdit.mentions.remove", { name })}
          title={t("videoEdit.mentions.remove", { name })}
          onClick={() => edit.remove(channel)}
        >
          <XIcon />
        </Button>
      )}
    </Chip>
  )
}

export function MentionSearch({
  edit,
  id,
  autoFocus,
  className,
  popupClassName,
  onEscape,
}: {
  edit: MentionEdit
  id: string
  autoFocus?: boolean
  className?: string
  popupClassName?: string
  /** Escape with nothing left to close. */
  onEscape?: () => void
}) {
  const { t } = useT()
  const open = useRef(false)
  return (
    <SuggestField
      id={id}
      value={edit.input}
      onValueChange={edit.setInput}
      items={edit.results}
      itemKey={(channel) => channel.id}
      itemText={edit.label}
      placeholder={t("curation.pickChannels")}
      autoFocus={autoFocus}
      className={className}
      popupClassName={popupClassName}
      onOpenChange={(next) => {
        open.current = next
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape" && !open.current && !isComposingKey(event))
          onEscape?.()
      }}
      onPick={edit.add}
      empty={edit.noResults}
      renderItem={(channel) => (
        <>
          <ChannelAvatar channel={channel} size={28} />
          <span className="min-w-0 flex-1 truncate">{edit.label(channel)}</span>
          {channel.org && (
            <span className="text-xs text-muted-foreground">{channel.org}</span>
          )}
        </>
      )}
    />
  )
}

export function MentionSuggestions({ edit }: { edit: MentionEdit }) {
  return (
    <SuggestionRow
      items={edit.suggestions.map((channel) => ({
        key: channel.id,
        label: edit.label(channel),
        channel,
        onPick: () => edit.add(channel),
      }))}
    />
  )
}

export function MentionLoadError({ edit }: { edit: MentionEdit }) {
  const { t } = useT()
  return (
    <div role="alert" className="flex flex-wrap items-center gap-2">
      <p className="text-sm text-destructive">
        {t("curation.errors.readFailed")}
      </p>
      <Button variant="outline" size="sm" onClick={edit.retry}>
        {t("curation.tryAgain")}
      </Button>
    </div>
  )
}
