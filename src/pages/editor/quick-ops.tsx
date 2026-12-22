import { useId, useState } from "react"
import { cn } from "cn"

import { ChannelPicker } from "@/components/common/channel-picker"
import { editorApi, errorMessage } from "@/components/editor/client"
import { Button } from "@/components/ui/button"
import { cardVariants } from "@/components/ui/card"
import { Spinner } from "@/components/ui/spinner"
import { Textarea } from "@/components/ui/textarea"
import {
  OPS_LIMIT,
  parseChannelLines,
  parseVideoLines,
  type ParsedLines,
} from "@/lib/editor/ops-parse"
import type { OpsResponse, OpsResult } from "@/lib/editor/types"

const STATUS = {
  queued: {
    label: "Queued",
    className: "text-emerald-700 dark:text-emerald-400",
  },
  not_found: {
    label: "Not found",
    className: "text-amber-700 dark:text-amber-400",
  },
  failed: { label: "Failed", className: "text-destructive" },
}

function OpsCard({
  title,
  hint,
  placeholder,
  action,
  parse,
  send,
  channelSearch,
}: {
  title: string
  hint: string
  placeholder: string
  action: string
  parse: (input: string) => ParsedLines
  send: (ids: string[]) => Promise<OpsResponse>
  /** Offers picking channels by name, for those without a link at hand. */
  channelSearch?: boolean
}) {
  const [input, setInput] = useState("")
  const [results, setResults] = useState<OpsResult[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [picked, setPicked] = useState<string[]>([])
  const pickerId = useId()
  const parsed = parse(input)
  const { invalid } = parsed
  const ids = [...new Set([...picked, ...parsed.ids])]
  // A pasted line can repeat a picked channel.
  const duplicates =
    parsed.duplicates + picked.length + parsed.ids.length - ids.length
  const excess = ids.length - OPS_LIMIT
  const failed = results.filter((result) => result.status === "failed")

  /** Retrying replaces only the rows it resends. */
  const run = async (batch: string[], retry = false) => {
    setBusy(true)
    setError("")
    let next: OpsResult[]
    try {
      next = (await send(batch)).results
    } catch (failure) {
      const message = errorMessage(failure)
      setError(message)
      next = batch.map((id) => ({ id, status: "failed", message }))
    }
    setResults((previous) => {
      if (!retry) return next
      const byId = new Map(next.map((result) => [result.id, result]))
      return previous.map((result) => byId.get(result.id) ?? result)
    })
    setBusy(false)
  }

  return (
    <section
      className={cn(
        cardVariants({ radius: "2xl", padding: "md" }),
        "grid content-start gap-3"
      )}
    >
      <div>
        <h2 className="text-sm font-semibold">{title}</h2>
        <p className="text-sm text-muted-foreground">{hint}</p>
      </div>
      {channelSearch && (
        <div>
          <label htmlFor={pickerId} className="sr-only">
            Search channels by name
          </label>
          <ChannelPicker
            id={pickerId}
            value={picked}
            onChange={setPicked}
            placeholder="Search channels by name"
          />
        </div>
      )}
      <Textarea
        aria-label={title}
        spellCheck={false}
        className="max-h-64 min-h-32 font-mono"
        placeholder={placeholder}
        value={input}
        onChange={(event) => setInput(event.target.value)}
      />
      {(input.trim() || picked.length > 0) && (
        <div className="text-sm" aria-live="polite">
          <p className="text-muted-foreground tabular-nums">
            {ids.length} valid
            {duplicates > 0 && `, ${duplicates} duplicates removed`}
            {invalid.length > 0 && `, ${invalid.length} invalid`}
          </p>
          {invalid.length > 0 && (
            <ul className="mt-1 max-h-32 overflow-y-auto text-destructive">
              {invalid.map((line) => (
                <li key={line.line} className="truncate" title={line.text}>
                  Line {line.line}: {line.reason}
                </li>
              ))}
            </ul>
          )}
          {excess > 0 && (
            <p className="text-destructive">
              At most {OPS_LIMIT} per run. Remove {excess}.
            </p>
          )}
        </div>
      )}
      <div className="flex gap-2">
        <Button
          disabled={busy || !ids.length || excess > 0}
          onClick={() => void run(ids)}
        >
          {busy && <Spinner />}
          {action}
        </Button>
        {failed.length > 0 && (
          <Button
            variant="outline"
            disabled={busy}
            onClick={() =>
              void run(
                failed.map((result) => result.id),
                true
              )
            }
          >
            Retry failed ({failed.length})
          </Button>
        )}
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {results.length > 0 && (
        <table className="w-full text-left text-sm">
          <thead className="text-xs text-muted-foreground">
            <tr className="border-b [&>th]:py-1.5 [&>th]:font-medium">
              <th>Entry</th>
              <th className="w-24">Status</th>
              <th>Message</th>
            </tr>
          </thead>
          <tbody>
            {results.map((result) => (
              <tr key={result.id} className="border-b [&>td]:py-1.5">
                <td className="pr-2 font-mono text-xs break-all">
                  {result.id}
                </td>
                <td className={STATUS[result.status].className}>
                  {STATUS[result.status].label}
                </td>
                <td className="text-muted-foreground">{result.message}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  )
}

export default function QuickOps() {
  return (
    <div className="grid items-start gap-4 xl:grid-cols-2">
      <OpsCard
        title="Add or refresh videos"
        hint="One YouTube or Holodex link, or video id, per line."
        placeholder="https://www.youtube.com/watch?v=…"
        action="Queue videos"
        parse={parseVideoLines}
        send={(ids) => editorApi.refreshVideos(ids)}
      />
      <OpsCard
        title="Recrawl channels"
        hint="Search by name, or enter one link, @handle or UC id per line."
        placeholder="@handle"
        action="Queue recrawls"
        parse={parseChannelLines}
        channelSearch
        send={(ids) => editorApi.recrawlChannels(ids)}
      />
    </div>
  )
}
