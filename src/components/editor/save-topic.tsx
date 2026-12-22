import { useState } from "react"
import { useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import { Callout } from "@/components/ui/callout"
import { ApiError } from "@/lib/api"
import type { EditorTopic, TopicRules } from "@/lib/editor/types"
import { editorApi, errorMessage } from "./client"
import { ConfirmDialog } from "./confirm-dialog"

export const TOPICS_KEY = ["editor", "topics"]

function Regex({ label, value }: { label: string; value: string | null }) {
  return (
    <div className="min-w-0">
      <div className="mb-1 text-xs text-muted-foreground">{label}</div>
      <pre className="max-h-32 overflow-auto rounded-lg bg-muted p-2 font-mono text-xs break-all whitespace-pre-wrap">
        {value ?? "(none)"}
      </pre>
    </div>
  )
}

/**
 * Confirms and writes a topic's rules. A topic changed by someone else in the
 * meantime is shown beside the draft rather than overwritten.
 */
export function SaveTopicDialog({
  topicId,
  saved,
  draft,
  impact,
  onSaved,
  onReload,
  onClose,
}: {
  topicId: string
  /** Undefined when the topic is new. */
  saved: EditorTopic | undefined
  draft: TopicRules
  /** Gained and lost counts, when the last run tested exactly this draft. */
  impact: { gained: number; lost: number } | null
  onSaved: () => void
  /** Drop the draft in favour of the server's version. */
  onReload: () => void
  onClose: () => void
}) {
  const client = useQueryClient()
  const [busy, setBusy] = useState(false)
  const [theirs, setTheirs] = useState<EditorTopic | null>(null)

  const store = (topic: EditorTopic) =>
    client.setQueryData<EditorTopic[]>(TOPICS_KEY, (topics = []) => [
      ...topics.filter((entry) => entry.id !== topic.id),
      topic,
    ])

  const save = async () => {
    const base = theirs ?? saved
    setBusy(true)
    try {
      store(
        await editorApi.saveTopic(topicId, {
          ...draft,
          ...(base
            ? {
                expected: {
                  regex_hint: base.regex_hint,
                  significance: base.significance,
                },
              }
            : { create: true }),
        })
      )
      toast.success(`Saved ${topicId}`)
      onSaved()
    } catch (error) {
      const current =
        error instanceof ApiError && error.status === 409
          ? (error.body as { current?: EditorTopic } | undefined)?.current
          : undefined
      if (current) setTheirs(current)
      else toast.error(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  const before = theirs ?? saved
  return (
    <ConfirmDialog
      open
      wide
      busy={busy}
      destructive={!!theirs}
      title={saved || theirs ? `Save ${topicId}` : `Create ${topicId}`}
      description="This changes how topics are assigned from now on. Existing videos are not retagged."
      confirmLabel={theirs ? "Overwrite their version" : "Save"}
      onConfirm={() => void save()}
      onClose={onClose}
    >
      {theirs && (
        <Callout tone="warning" className="flex-wrap items-center">
          <span className="flex-1">
            Someone else changed this topic since you loaded it. Their version
            is on the left.
          </span>
          <button
            type="button"
            className="rounded-sm font-medium underline focus-ring"
            onClick={() => {
              store(theirs)
              onReload()
            }}
          >
            Discard my draft and load theirs
          </button>
        </Callout>
      )}
      <div className="grid grid-cols-2 gap-3">
        <Regex
          label={theirs ? "Their regex" : "Current regex"}
          value={before?.regex_hint ?? null}
        />
        <Regex label="Your regex" value={draft.regex_hint} />
      </div>
      <p>
        Significance:{" "}
        <span className="font-medium tabular-nums">
          {before?.significance ?? "none"}
        </span>{" "}
        →{" "}
        <span className="font-medium tabular-nums">
          {draft.significance ?? "none"}
        </span>
      </p>
      <p className="text-muted-foreground">
        {impact
          ? `Last run: gains ${impact.gained} videos, loses ${impact.lost}.`
          : "This draft has not been run, so its effect is unknown."}
      </p>
      <Callout tone="warning">
        It's preferred to use the discord bot to /topicset instead of using the web UI. The bot will show you more about how the
        update is progressing. Are you sure you want to save here?
      </Callout>
    </ConfirmDialog>
  )
}
