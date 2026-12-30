import { useState } from "react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { reconcileVideoEdits } from "@/lib/curation-cache"
import type { TestRow } from "@/lib/editor/types"
import { planTopicEdit } from "@/lib/selection-actions/topics"
import { TOPIC_VIDEO_LIMIT } from "@/lib/selection-actions/definitions"
import { editorApi, errorMessage } from "./client"
import { ConfirmDialog } from "./confirm-dialog"

/** Sends one topic write and reports which videos the server actually took. */
async function write(ids: string[], topic: string | null) {
  const result = (await editorApi.setTopics(
    planTopicEdit(ids, topic),
    AbortSignal.timeout(30_000)
  )) as { updated_video_ids?: string[]; skipped_video_ids?: string[] } | null
  const updated = result?.updated_video_ids ?? []
  reconcileVideoEdits(
    Object.fromEntries(updated.map((id) => [id, { topicId: topic }]))
  )
  return { updated, skipped: result?.skipped_video_ids ?? [] }
}

const videos = (count: number) => `${count} video${count === 1 ? "" : "s"}`

export function ApplyBar({
  topic,
  unsaved,
  rows,
  onClear,
  onTagged,
}: {
  topic: string
  /** The topic does not exist on the server yet. */
  unsaved: boolean
  rows: TestRow[]
  onClear: () => void
  /** Tells the table what each video is now tagged with. */
  onTagged: (topics: Map<string, string | null>) => void
}) {
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const overwritten = rows.filter(
    (row) => row.current_topic_id && row.current_topic_id !== topic
  ).length
  const tooMany = rows.length > TOPIC_VIDEO_LIMIT

  /** One write per distinct previous topic, clearing those that had none. */
  const undo = async (previous: Map<string, string | null>) => {
    const groups = new Map<string | null, string[]>()
    for (const [id, was] of previous)
      groups.set(was, [...(groups.get(was) ?? []), id])
    let restored = 0
    let failure = ""
    for (const [was, ids] of groups) {
      try {
        const { updated } = await write(ids, was)
        restored += updated.length
        onTagged(new Map(updated.map((id) => [id, was])))
      } catch (error) {
        failure = errorMessage(error)
      }
    }
    if (restored === previous.size)
      toast.success(`Restored ${videos(restored)}`)
    else
      toast.error(
        `Restored ${restored} of ${videos(previous.size)}. ${failure}`.trim()
      )
  }

  const apply = async () => {
    setBusy(true)
    try {
      const previous = new Map(
        rows.map((row) => [row.id, row.current_topic_id])
      )
      const { updated, skipped } = await write([...previous.keys()], topic)
      onTagged(new Map(updated.map((id) => [id, topic])))
      const changed = new Map(
        updated.map((id) => [id, previous.get(id) ?? null])
      )
      const message = skipped.length
        ? `Tagged ${videos(updated.length)}; ${skipped.length} skipped: ${skipped.slice(0, 5).join(", ")}${skipped.length > 5 ? "…" : ""}`
        : `Tagged ${videos(updated.length)} as ${topic}`
      const notify = skipped.length ? toast.warning : toast.success
      notify(message, {
        duration: 15_000,
        action: changed.size
          ? { label: "Undo", onClick: () => void undo(changed) }
          : undefined,
      })
      onClear()
    } catch (error) {
      toast.error(
        `${errorMessage(error)} Run the test again to see what changed.`
      )
    } finally {
      setBusy(false)
      setConfirming(false)
    }
  }

  return (
    <div className="sticky bottom-4 z-20 mx-auto flex w-fit items-center gap-3 rounded-4xl bg-popover py-2 pr-2 pl-4 text-sm shadow-2xl ring-1 ring-foreground/10">
      <span className="tabular-nums">{rows.length} selected</span>
      <Button variant="ghost" size="sm" onClick={onClear}>
        Clear
      </Button>
      {(unsaved || tooMany) && (
        <span className="text-muted-foreground">
          {unsaved
            ? "Save the topic before applying it"
            : `At most ${TOPIC_VIDEO_LIMIT} at a time`}
        </span>
      )}
      <Button
        size="sm"
        disabled={unsaved || tooMany}
        onClick={() => setConfirming(true)}
      >
        Apply {topic} to {videos(rows.length)}
      </Button>
      <ConfirmDialog
        open={confirming}
        busy={busy}
        destructive={overwritten > 0}
        title={`Apply ${topic} to ${videos(rows.length)}?`}
        description={
          overwritten
            ? `${videos(overwritten)} currently ${overwritten === 1 ? "has" : "have"} a different topic, which will be overwritten.`
            : "None of them has a different topic."
        }
        confirmLabel="Apply topic"
        onConfirm={() => void apply()}
        onClose={() => setConfirming(false)}
      />
    </div>
  )
}
