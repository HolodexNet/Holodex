import { useRef, useState } from "react"
import { cn } from "cn"

import { PencilSimpleIcon, PlusIcon, ProhibitIcon } from "@/components/icons"
import { chipVariants } from "@/components/ui/chip"
import { ComboboxTrigger } from "@/components/ui/combobox"
import { Spinner } from "@/components/ui/spinner"
import { TopicPicker } from "@/components/video-edit/topic-picker"
import { useTopicEdit } from "@/components/video-edit/use-topic-edit"
import { useT } from "@/lib/i18n"
import type { Video } from "@/lib/types"
import { NO_TOPIC } from "@/lib/video-edit/topic-choice"
import { TopicChip } from "./topic-chip"

/** The topic badge with a pencil on its end, or a way to add one. */
export function EditableTopic({ video }: { video: Video }) {
  const { t } = useT()
  const badge = useRef<HTMLDivElement>(null)
  // The list loads once someone reaches for it, to be there when it opens.
  const [armed, setArmed] = useState(false)
  const arm = () => setArmed(true)
  const edit = useTopicEdit(video, armed)
  const { topic, saving } = edit
  const never = !topic && edit.choice === NO_TOPIC
  const action = saving ? (
    <Spinner className="size-3" />
  ) : topic || never ? (
    <PencilSimpleIcon className="size-3" />
  ) : (
    <PlusIcon className="size-3" />
  )
  return (
    <TopicPicker edit={edit} anchor={badge} onOpen={arm}>
      <div ref={badge} className="flex min-w-0 items-center gap-px">
        <TopicChip video={video} topic={topic} className="rounded-r-sm" />
        <ComboboxTrigger
          showIcon={false}
          onPointerEnter={arm}
          onFocus={arm}
          aria-label={
            topic ? t("videoEdit.topic.change") : t("videoEdit.topic.title")
          }
          title={topic ? t("videoEdit.topic.change") : undefined}
          className={cn(
            chipVariants({
              size: "sm",
              tone: topic || never ? "muted" : "outline",
            }),
            "relative text-muted-foreground after:absolute after:-inset-y-2 after:-right-1 after:left-0 hover:text-foreground focus-visible:z-10 data-popup-open:text-foreground",
            topic || never
              ? "hover:bg-accent data-popup-open:bg-accent"
              : "border-dashed hover:bg-muted data-popup-open:bg-muted",
            topic && "w-7 justify-center rounded-l-sm px-0"
          )}
        >
          {topic ? (
            action
          ) : never ? (
            <>
              <ProhibitIcon className="size-3.5" />
              {t("videoEdit.topic.never")}
              {action}
            </>
          ) : (
            <>
              {action}
              {t("videoEdit.topic.title")}
            </>
          )}
        </ComboboxTrigger>
      </div>
    </TopicPicker>
  )
}
