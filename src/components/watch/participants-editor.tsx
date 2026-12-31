import { useId } from "react"

import {
  MentionChip,
  MentionLoadError,
  MentionSearch,
  MentionSuggestions,
} from "@/components/video-edit/mention-parts"
import { useMentionEdit } from "@/components/video-edit/use-mention-edit"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { useT } from "@/lib/i18n"
import type { Video } from "@/lib/types"

/** The list of participants, with its chips where they were, open for editing. */
export function ParticipantsEditor({
  video,
  onDone,
}: {
  video: Video
  onDone: () => void
}) {
  const { t } = useT()
  const fieldId = useId()
  const edit = useMentionEdit(video)
  return (
    <section>
      <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold">
        <label htmlFor={fieldId}>{t("videoEdit.mentions.title")}</label>
        {edit.busy && <Spinner className="size-3.5" />}
      </h2>
      <ul className="flex flex-wrap items-center gap-2">
        {edit.mentions.map((channel) => (
          <MentionChip
            key={channel.id}
            edit={edit}
            channel={channel}
            tone="card"
          />
        ))}
        <li className="flex items-center gap-2">
          <MentionSearch
            edit={edit}
            id={fieldId}
            // On a phone the keyboard would cover the suggestions.
            autoFocus={window.matchMedia("(pointer: fine)").matches}
            className="h-8 w-52"
            popupClassName="w-72"
            onEscape={onDone}
          />
          <Button size="sm" variant="secondary" onClick={onDone}>
            {t("curation.done")}
          </Button>
        </li>
      </ul>
      <div className="mt-3 grid gap-3 empty:hidden">
        {edit.failed && <MentionLoadError edit={edit} />}
        <MentionSuggestions edit={edit} />
      </div>
    </section>
  )
}
