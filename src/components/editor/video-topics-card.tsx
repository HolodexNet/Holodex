import { useState } from "react"
import { cn } from "cn"

import { Button } from "@/components/ui/button"
import { cardVariants } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Spinner } from "@/components/ui/spinner"
import { Textarea } from "@/components/ui/textarea"
import { reconcileVideoEdits } from "@/lib/curation-cache"
import { OPS_LIMIT, parseVideoLines } from "@/lib/editor/ops-parse"
import type { VideoTopic, VideoTopicsResponse } from "@/lib/editor/types"
import { queryClient } from "@/lib/queries"
import { editorApi, errorMessage } from "./client"
import { ConfirmDialog } from "./confirm-dialog"
import { ParseSummary } from "./parse-summary"

const SET_BY = {
  person: {
    label: "A person",
    className: "font-medium text-amber-700 dark:text-amber-400",
  },
  crawler: { label: "The crawler", className: "" },
  rules: { label: "Topic rules", className: "text-muted-foreground" },
}

const plural = (count: number, noun: string) =>
  `${count} ${noun}${count === 1 ? "" : "s"}`

function Topic({ id }: { id: string | null }) {
  return id ?? <span className="text-muted-foreground">No topic</span>
}

/** Shows who decided each video's topic, and hands chosen ones back to the rules. */
export function VideoTopicsCard() {
  const [input, setInput] = useState("")
  const [result, setResult] = useState<VideoTopicsResponse | null>(null)
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set())
  const [busy, setBusy] = useState<"check" | "unset" | null>(null)
  const [confirming, setConfirming] = useState(false)
  const [error, setError] = useState("")
  const [notice, setNotice] = useState("")
  const parsed = parseVideoLines(input)
  const chosen = (result?.videos ?? []).filter((video) =>
    selected.has(video.id)
  )

  const check = async () => {
    setBusy("check")
    setError("")
    setNotice("")
    try {
      const next = await editorApi.videoTopics(parsed.ids)
      setResult(next)
      setSelected(
        new Set(
          next.videos
            .filter((video) => video.set_by === "person")
            .map((video) => video.id)
        )
      )
    } catch (failure) {
      setError(errorMessage(failure))
    } finally {
      setBusy(null)
    }
  }

  const unset = async () => {
    setBusy("unset")
    setError("")
    setNotice("")
    try {
      const { videos } = await editorApi.unsetVideoTopics(
        chosen.map((video) => video.id)
      )
      const updated = new Map<string, VideoTopic>(
        videos.map((video) => [video.id, video])
      )
      setResult(
        (previous) =>
          previous && {
            ...previous,
            videos: previous.videos.map(
              (video) => updated.get(video.id) ?? video
            ),
          }
      )
      setSelected(new Set())
      reconcileVideoEdits(
        Object.fromEntries(
          videos.map((video) => [video.id, { topicId: video.topic_id }])
        )
      )
      void queryClient.invalidateQueries({ queryKey: ["video-topic"] })
      const done = videos.filter((video) => video.set_by === "rules").length
      setNotice(
        `Unset ${plural(done, "topic")}. The topic rules decide ${done === 1 ? "it" : "them"} from now on.`
      )
    } catch (failure) {
      setError(`${errorMessage(failure)} Check again to see what changed.`)
    } finally {
      setBusy(null)
      setConfirming(false)
    }
  }

  const toggle = (id: string, checked: boolean) =>
    setSelected((previous) => {
      const next = new Set(previous)
      if (checked) next.add(id)
      else next.delete(id)
      return next
    })

  return (
    <section
      className={cn(
        cardVariants({ radius: "2xl", padding: "md" }),
        "grid content-start gap-3 xl:col-span-2"
      )}
    >
      <div>
        <h2 className="text-sm font-semibold">Check or unset topics</h2>
        <p className="text-sm text-muted-foreground">
          See whether a person set a video&apos;s topic, and what the topic
          rules would pick. One YouTube or Holodex link, or video id, per line.
        </p>
      </div>
      <Textarea
        aria-label="Videos to check"
        spellCheck={false}
        className="max-h-64 min-h-24 font-mono"
        placeholder="https://www.youtube.com/watch?v=…"
        value={input}
        onChange={(event) => setInput(event.target.value)}
      />
      {input.trim() && (
        <ParseSummary
          count={parsed.ids.length}
          duplicates={parsed.duplicates}
          invalid={parsed.invalid}
        />
      )}
      <div>
        <Button
          disabled={
            !!busy || !parsed.ids.length || parsed.ids.length > OPS_LIMIT
          }
          onClick={() => void check()}
        >
          {busy === "check" && <Spinner />}
          Check topics
        </Button>
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {result && (
        <>
          {result.videos.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full min-w-xl text-left text-sm">
                <thead className="text-xs text-muted-foreground">
                  <tr className="border-b [&>th]:px-2 [&>th]:py-1.5 [&>th]:font-medium">
                    <th className="w-8">
                      <span className="sr-only">Unset</span>
                    </th>
                    <th>Video</th>
                    <th className="w-36">Topic now</th>
                    <th className="w-28">Set by</th>
                    <th className="w-36">Rules would pick</th>
                  </tr>
                </thead>
                <tbody>
                  {result.videos.map((video) => (
                    <tr
                      key={video.id}
                      className="border-b has-data-checked:bg-muted [&>td]:px-2 [&>td]:py-1.5"
                    >
                      <td>
                        {video.set_by !== "rules" && (
                          <Checkbox
                            aria-label={`Unset the topic of ${video.title ?? video.id}`}
                            checked={selected.has(video.id)}
                            disabled={!!busy}
                            onCheckedChange={(checked) =>
                              toggle(video.id, checked)
                            }
                          />
                        )}
                      </td>
                      <td>
                        <a
                          href={`/watch/${video.id}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="rounded-sm wrap-break-word focus-ring hover:underline"
                        >
                          {video.title || video.id}
                        </a>
                        <div className="font-mono text-xs text-muted-foreground">
                          {video.id}
                        </div>
                      </td>
                      <td className="wrap-break-word">
                        <Topic id={video.topic_id} />
                      </td>
                      <td className={SET_BY[video.set_by].className}>
                        {SET_BY[video.set_by].label}
                      </td>
                      <td className="wrap-break-word">
                        <Topic id={video.rules_topic_id} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {result.not_found.length > 0 && (
            <p className="text-sm text-amber-700 dark:text-amber-400">
              Not in Holodex:{" "}
              <span className="font-mono text-xs break-all">
                {result.not_found.join(", ")}
              </span>
            </p>
          )}
          <p role="status" className="text-sm empty:hidden">
            {notice}
          </p>
          {result.videos.some((video) => video.set_by !== "rules") && (
            <div className="grid justify-items-start gap-2">
              <p className="max-w-prose text-sm text-muted-foreground">
                Unsetting returns a video to the topic rules, which then follow
                its title. Clearing a topic elsewhere is different: that keeps
                the video without a topic, and the rules leave it alone.
              </p>
              <Button
                variant="destructive"
                disabled={!!busy || !chosen.length}
                onClick={() => setConfirming(true)}
              >
                Unset {plural(chosen.length, "topic")}…
              </Button>
            </div>
          )}
        </>
      )}
      <ConfirmDialog
        open={confirming}
        busy={busy === "unset"}
        destructive
        wide
        title={`Unset ${plural(chosen.length, "topic")}?`}
        description="These choices are removed, and the topic rules take over."
        confirmLabel={`Unset ${plural(chosen.length, "topic")}`}
        onConfirm={() => void unset()}
        onClose={() => setConfirming(false)}
      >
        <ul className="max-h-[40dvh] divide-y overflow-y-auto rounded-xl border px-3 text-sm">
          {chosen.map((video) => (
            <li key={video.id} className="py-2">
              <p className="truncate" title={video.title ?? undefined}>
                {video.title || video.id}
              </p>
              <p className="text-xs">
                <Topic id={video.topic_id} />
                <span className="text-muted-foreground"> becomes </span>
                <Topic id={video.rules_topic_id} />
              </p>
            </li>
          ))}
        </ul>
      </ConfirmDialog>
    </section>
  )
}
