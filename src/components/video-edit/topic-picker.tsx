import { useState, type ReactNode, type RefObject } from "react"
import { cn } from "cn"

import { ProhibitIcon, RobotIcon } from "@/components/icons"
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxGroup,
  ComboboxInput,
  ComboboxItem,
  ComboboxLabel,
  ComboboxList,
  ComboboxSeparator,
} from "@/components/ui/combobox"
import { useT } from "@/lib/i18n"
import { topicLabel } from "@/lib/video-edit/suggestions"
import { AUTOMATIC, NO_TOPIC } from "@/lib/video-edit/topic-choice"
import type { TopicEdit } from "./use-topic-edit"

const MAX_OPTIONS = 60

/** The list behind a topic control, whose `ComboboxTrigger` is in `children`. */
export function TopicPicker({
  edit,
  anchor,
  onOpen,
  children,
}: {
  edit: TopicEdit
  anchor: RefObject<HTMLElement | null>
  onOpen?: () => void
  children: ReactNode
}) {
  const { t } = useT()
  const [query, setQuery] = useState("")
  const typed = topicLabel(query.trim()).toLowerCase()
  const matches = (label: string) => label.toLowerCase().includes(typed)

  const suggested = typed
    ? []
    : [...(edit.topic ? [edit.topic] : []), ...edit.suggestions]
  const topics = edit.options
    .filter((id) => matches(topicLabel(id)) && !suggested.includes(id))
    .slice(0, MAX_OPTIONS)
  const others = edit.curator
    ? [
        {
          value: AUTOMATIC,
          icon: RobotIcon,
          label: t("videoEdit.topic.auto"),
          hint: edit.rulesTopic
            ? t("videoEdit.topic.autoPick", {
                topic: topicLabel(edit.rulesTopic),
              })
            : t("videoEdit.topic.autoHint"),
        },
        {
          value: NO_TOPIC,
          icon: ProhibitIcon,
          label: t("videoEdit.topic.never"),
          hint: t("videoEdit.topic.neverHint"),
        },
      ].filter((other) => matches(other.label))
    : []

  const topicItem = (id: string) => (
    <ComboboxItem
      key={id}
      value={id}
      // Keeps the arrow keys from moving to a row that's under the pinned ones.
      className={cn("py-1.5 capitalize", others.length > 0 && "scroll-mb-28")}
    >
      <span className="truncate">{topicLabel(id)}</span>
    </ComboboxItem>
  )

  return (
    <Combobox
      items={[...suggested, ...topics, ...others.map((other) => other.value)]}
      filter={null}
      value={edit.choice}
      onValueChange={(next, { reason }) => {
        // Typing on the closed trigger also picks, and here that would save.
        if (next && reason === "item-press") edit.apply(next)
      }}
      inputValue={query}
      onInputValueChange={setQuery}
      onOpenChange={(open) => {
        if (open) onOpen?.()
      }}
      onOpenChangeComplete={(open) => {
        if (!open) setQuery("")
      }}
      autoHighlight
    >
      {children}
      <ComboboxContent
        anchor={anchor}
        className="w-72"
        aria-label={t("videoEdit.topic.title")}
      >
        <ComboboxInput
          showTrigger={false}
          aria-label={t("curation.topics.choose")}
          placeholder={t("curation.topics.choose")}
        />
        <ComboboxEmpty className="py-4">
          {t(
            edit.loadingOptions
              ? "curation.topics.loading"
              : "curation.topics.empty"
          )}
        </ComboboxEmpty>
        <ComboboxList className="max-h-[min(--spacing(84),calc(var(--available-height)-(--spacing(10))))]">
          {suggested.length > 0 && (
            <ComboboxGroup>
              <ComboboxLabel className="px-3 pt-2 pb-1">
                {t("videoEdit.suggested")}
              </ComboboxLabel>
              {suggested.map(topicItem)}
            </ComboboxGroup>
          )}
          {suggested.length > 0 && topics.length > 0 && <ComboboxSeparator />}
          {topics.map(topicItem)}
          {others.length > 0 && (
            <div
              className={cn(
                !typed &&
                  "sticky bottom-0 -mx-1 -mb-1 border-t bg-popover p-1 not-first:mt-1"
              )}
            >
              {others.map(({ value, icon: Icon, label, hint }) => (
                <ComboboxItem key={value} value={value} className="py-1.5">
                  <Icon className="text-muted-foreground" />
                  <span className="min-w-0">
                    <span className="block">{label}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {hint}
                    </span>
                  </span>
                </ComboboxItem>
              ))}
            </div>
          )}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  )
}
