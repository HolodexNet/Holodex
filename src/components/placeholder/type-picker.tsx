import type { ReactNode } from "react"
import { cn } from "cn"

import {
  BroadcastIcon,
  CalendarBlankIcon,
  LogoYoutubeIcon,
} from "@/components/icons"
import { useT, type Translator } from "@/lib/i18n"
import { PLACEHOLDER_TYPES } from "@/lib/placeholder"
import type { PlaceholderType } from "@/lib/types"

/** The same icons as on the cards. */
export function TypeIcon({ type }: { type?: PlaceholderType | null }) {
  if (type === "event") return <CalendarBlankIcon />
  if (type === "external-stream") return <BroadcastIcon />
  return <LogoYoutubeIcon />
}

function typeCopy(t: Translator["t"], type: PlaceholderType) {
  switch (type) {
    case "scheduled-yt-stream":
      return {
        title: t("placeholderForm.types.youtube"),
        hint: t("placeholderForm.types.youtubeHint"),
      }
    case "external-stream":
      return {
        title: t("placeholderForm.types.external"),
        hint: t("placeholderForm.types.externalHint"),
      }
    case "event":
      return {
        title: t("placeholderForm.types.event"),
        hint: t("placeholderForm.types.eventHint"),
      }
  }
}

export function TypePicker({
  value,
  onChange,
}: {
  value: PlaceholderType
  onChange: (type: PlaceholderType) => void
}) {
  const { t } = useT()
  return (
    <fieldset>
      <legend className="mb-3 text-sm font-medium">
        {t("placeholderForm.type")}
      </legend>
      <div className="grid gap-2 @lg:grid-cols-3">
        {PLACEHOLDER_TYPES.map((type) => {
          const copy = typeCopy(t, type)
          const checked = value === type
          return (
            <label
              key={type}
              data-selected={checked || undefined}
              className="flex cursor-pointer items-center gap-3 rounded-2xl border selectable p-3 transition-colors hover:bg-muted/40 has-focus-visible:ring-[3px] has-focus-visible:ring-ring/50 @lg:flex-col @lg:items-start"
            >
              <input
                type="radio"
                name="placeholder-type"
                value={type}
                checked={checked}
                onChange={() => onChange(type)}
                className="sr-only"
              />
              <TypeBadge selected={checked}>
                <TypeIcon type={type} />
              </TypeBadge>
              <span className="grid min-w-0 gap-0.5">
                <span className="text-sm leading-snug font-semibold">
                  {copy.title}
                </span>
                <span className="text-xs text-pretty text-muted-foreground">
                  {copy.hint}
                </span>
              </span>
            </label>
          )
        })}
      </div>
    </fieldset>
  )
}

function TypeBadge({
  selected,
  children,
}: {
  selected: boolean
  children: ReactNode
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex size-10 shrink-0 items-center justify-center rounded-xl transition-colors [&_svg]:size-5",
        selected ? "bg-primary/12 text-brand" : "bg-muted text-muted-foreground"
      )}
    >
      {children}
    </span>
  )
}
