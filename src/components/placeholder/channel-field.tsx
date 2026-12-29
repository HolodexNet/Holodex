import { useRef, useState } from "react"
import { useQuery } from "@tanstack/react-query"

import { ChannelAvatar } from "@/components/common/channel-avatar"
import { Button } from "@/components/ui/button"
import { Chip } from "@/components/ui/chip"
import { Field, FieldError, FieldLabel } from "@/components/ui/field"
import { SuggestField } from "@/components/video-edit/suggest-field"
import { useDebounced } from "@/hooks/use-debounced"
import { api } from "@/lib/api"
import { useT } from "@/lib/i18n"
import type { ChannelSummary } from "@/lib/types"
import { channelName } from "@/lib/video"
import { useRecentVtubers } from "@/stores/recent-vtubers"
import { useSettings } from "@/stores/settings"

/** Finds one VTuber, with the most recent ones a click away. */
export function ChannelField({
  id,
  channel,
  onChange,
  locked,
  error,
}: {
  id: string
  channel: ChannelSummary | null
  onChange: (channel: ChannelSummary | null) => void
  /** An existing entry stays with its channel. */
  locked: boolean
  error?: string
}) {
  const { t } = useT()
  const changeRef = useRef<HTMLButtonElement>(null)
  const preferEnglish = useSettings((s) => s.useEnglishName)
  const recent = useRecentVtubers((s) => s.recent)
  const [text, setText] = useState("")
  const query = useDebounced(text.trim(), 250)
  const search = useQuery({
    queryKey: ["autocomplete", query],
    queryFn: ({ signal }) => api.autocomplete(query, signal),
    enabled: query.length >= 2,
    staleTime: 5 * 60_000,
    placeholderData: (previous) => previous,
  })
  const results = query.length >= 2 ? (search.data?.vtuber ?? []) : []
  const label = (item: ChannelSummary) => channelName(item, preferEnglish)

  const pick = (next: ChannelSummary) => {
    setText("")
    useRecentVtubers.getState().remember(next)
    onChange(next)
    // The search box this came from is gone, and the keyboard's place with it.
    requestAnimationFrame(() => changeRef.current?.focus())
  }

  return (
    <Field data-invalid={!!error || undefined}>
      <FieldLabel htmlFor={channel ? undefined : id}>
        {t("placeholderForm.channel")}
      </FieldLabel>
      {channel ? (
        <div className="flex items-center gap-3 rounded-2xl border bg-muted/40 p-3">
          <ChannelAvatar channel={channel} size={44} />
          <div className="min-w-0 flex-1">
            <div className="truncate font-medium">{label(channel)}</div>
            {channel.org && (
              <div className="truncate text-xs text-muted-foreground">
                {channel.org}
              </div>
            )}
          </div>
          {!locked && (
            <Button
              ref={changeRef}
              variant="outline"
              size="sm"
              onClick={() => onChange(null)}
            >
              {t("channelRequest.finder.change")}
            </Button>
          )}
        </div>
      ) : (
        <>
          <SuggestField
            id={id}
            value={text}
            onValueChange={setText}
            items={results}
            itemKey={(item) => item.id}
            itemText={label}
            placeholder={t("placeholderForm.channelSearch")}
            popupClassName="w-(--anchor-width)"
            className="h-10"
            onPick={pick}
            autoHighlight
            stale={query !== text.trim() || search.isPlaceholderData}
            busy={search.isFetching}
            invalid={!!error}
            empty={
              text.trim().length < 2
                ? undefined
                : query !== text.trim() || search.isFetching
                  ? t("component.search.searching")
                  : t("component.search.noMatch")
            }
            renderItem={(item) => (
              <>
                <ChannelAvatar channel={item} size={32} />
                <span className="min-w-0 flex-1 truncate">{label(item)}</span>
                {item.org && (
                  <span className="text-xs text-muted-foreground">
                    {item.org}
                  </span>
                )}
              </>
            )}
          />
          {recent.length > 0 && (
            <div
              role="group"
              aria-label={t("placeholderForm.recent")}
              className="flex flex-wrap gap-1.5"
            >
              {recent.map((item) => (
                <Chip
                  key={item.id}
                  tone="card"
                  avatar
                  render={<button type="button" onClick={() => pick(item)} />}
                >
                  <ChannelAvatar channel={item} size={24} />
                  <span className="max-w-40 truncate">{label(item)}</span>
                </Chip>
              ))}
            </div>
          )}
          {error && <FieldError>{error}</FieldError>}
        </>
      )}
    </Field>
  )
}
