import { useId, useRef } from "react"
import { cn } from "cn"

import { LockSimpleIcon, TagIcon } from "@/components/icons"
import { Button, buttonVariants } from "@/components/ui/button"
import { cardVariants } from "@/components/ui/card"
import { ComboboxTrigger } from "@/components/ui/combobox"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import { useT } from "@/lib/i18n"
import type { Video } from "@/lib/types"
import { topicLabel } from "@/lib/video-edit/suggestions"
import { AUTOMATIC, NO_TOPIC } from "@/lib/video-edit/topic-choice"
import { SuggestionRow } from "./suggestion-row"
import { TopicPicker } from "./topic-picker"
import { useTopicEdit } from "./use-topic-edit"

/** One video's topic. Choosing one saves it; there is nothing else to press. */
export function TopicEditor({ video }: { video: Video }) {
  const { t } = useT()
  const fieldId = useId()
  const field = useRef<HTMLButtonElement>(null)
  const edit = useTopicEdit(video)
  const { current, topic, choice } = edit

  return (
    <section
      className={cn(
        cardVariants({ radius: "2xl", padding: "md" }),
        "grid gap-3"
      )}
    >
      <header className="flex items-center gap-2">
        <TagIcon className="size-4 text-muted-foreground" />
        <h2 className="text-sm font-semibold">
          <label htmlFor={fieldId}>{t("videoEdit.topic.title")}</label>
        </h2>
        {(edit.saving || current.isPending) && <Spinner />}
        {edit.saved && (
          <span className="text-xs text-muted-foreground">
            {t("videoEdit.saved")}
          </span>
        )}
      </header>

      {current.isError ? (
        <div role="alert" className="flex flex-wrap items-center gap-2">
          <p className="text-sm text-destructive">
            {t("videoEdit.topic.loadFailed")}
          </p>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void current.refetch()}
          >
            {t("curation.topics.tryAgain")}
          </Button>
        </div>
      ) : current.isPending ? (
        <Skeleton className="h-9 w-full rounded-4xl" />
      ) : edit.editable ? (
        <>
          <TopicPicker edit={edit} anchor={field}>
            <ComboboxTrigger
              ref={field}
              id={fieldId}
              className={cn(
                buttonVariants({ variant: "outline" }),
                "w-full font-normal"
              )}
            >
              <span
                className={cn(
                  "min-w-0 flex-1 truncate text-left",
                  topic ? "capitalize" : "text-muted-foreground"
                )}
              >
                {topic
                  ? topicLabel(topic)
                  : choice === NO_TOPIC
                    ? t("videoEdit.topic.never")
                    : t("curation.topics.choose")}
              </span>
              {edit.curator && topic && choice === AUTOMATIC && (
                <span className="text-xs text-muted-foreground">
                  {t("videoEdit.topic.auto")}
                </span>
              )}
            </ComboboxTrigger>
          </TopicPicker>
          <SuggestionRow
            items={edit.suggestions.map((id) => ({
              key: id,
              label: topicLabel(id),
              onPick: () => edit.apply(id),
            }))}
            className="capitalize"
          />
          {!edit.curator && topic && (
            <p className="text-xs text-muted-foreground">
              {t("videoEdit.topic.ownHint")}
            </p>
          )}
        </>
      ) : (
        <div className="grid gap-1.5">
          <p
            id={fieldId}
            className="text-sm font-medium capitalize"
            aria-live="polite"
          >
            {topic ? topicLabel(topic) : t("videoEdit.topic.none")}
          </p>
          {edit.user && (
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <LockSimpleIcon className="size-3.5 shrink-0" />
              {t("videoEdit.topic.locked")}
            </p>
          )}
        </div>
      )}
    </section>
  )
}
