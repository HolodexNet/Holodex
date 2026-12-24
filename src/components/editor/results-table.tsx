import { useRef } from "react"

import { CheckIcon } from "@/components/icons"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import type { TestRow } from "@/lib/editor/types"
import { HighlightedTitle } from "./highlighted-title"

function Winner({ row, topic }: { row: TestRow; topic: string }) {
  if (!row.winner_topic_id)
    return <span className="text-muted-foreground">—</span>
  return (
    <Tooltip>
      <TooltipTrigger className="cursor-help rounded-sm text-left focus-ring">
        {row.winner_topic_id === topic ? (
          <span className="font-medium">This topic</span>
        ) : (
          <span className="text-amber-700 dark:text-amber-400">
            {row.winner_topic_id} beats it
          </span>
        )}
      </TooltipTrigger>
      <TooltipContent>
        <table className="tabular-nums [&_td]:px-1.5 [&_th]:px-1.5 [&_th]:text-left">
          <thead>
            <tr>
              <th>Topic</th>
              <th>Significance</th>
              <th>Bit length</th>
              <th>Strength</th>
            </tr>
          </thead>
          <tbody>
            {row.candidates.map((candidate) => (
              <tr key={candidate.topic_id}>
                <td>{candidate.topic_id}</td>
                <td>{candidate.significance ?? "—"}</td>
                <td>{candidate.bit_length}</td>
                <td>{candidate.strength}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </TooltipContent>
    </Tooltip>
  )
}

/** Rows with checkboxes; shift-click selects the run between two of them. */
export function ResultsTable({
  rows,
  topic,
  selected,
  onSelect,
}: {
  rows: TestRow[]
  /** Null in plain testing, which has no winner and nothing to apply. */
  topic: string | null
  selected: ReadonlyMap<string, TestRow>
  onSelect: (rows: TestRow[], checked: boolean) => void
}) {
  const anchor = useRef<string | null>(null)
  const shift = useRef(false)
  const all = rows.length > 0 && rows.every((row) => selected.has(row.id))

  const toggle = (row: TestRow, checked: boolean) => {
    const from = rows.findIndex((entry) => entry.id === anchor.current)
    const to = rows.indexOf(row)
    onSelect(
      shift.current && from >= 0
        ? rows.slice(Math.min(from, to), Math.max(from, to) + 1)
        : [row],
      checked
    )
    anchor.current = row.id
  }

  return (
    <table className="w-full min-w-xl text-left text-sm">
      <thead className="sticky top-(--header-height) z-10 bg-background text-xs text-muted-foreground shadow-[0_1px_0_var(--border)]">
        <tr className="[&>th]:px-2 [&>th]:py-2 [&>th]:font-medium">
          {topic && (
            <th className="w-8">
              <Checkbox
                aria-label="Select all shown"
                checked={all}
                onCheckedChange={(checked) => onSelect(rows, checked)}
              />
            </th>
          )}
          <th className="w-20">
            <span className="sr-only">Thumbnail</span>
          </th>
          <th>Title</th>
          <th className="w-40 max-xl:hidden">Channel</th>
          <th className="w-24 max-xl:hidden">Date</th>
          <th className="w-28">Current</th>
          <th className="w-16">Manual</th>
          {topic && <th className="w-32">Winner</th>}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr
            key={row.id}
            className="border-b hover:bg-muted/50 has-data-checked:bg-muted [&>td]:px-2 [&>td]:py-1.5"
          >
            {topic && (
              <td
                onClickCapture={(event) => {
                  shift.current = event.shiftKey
                }}
                onKeyDownCapture={(event) => {
                  shift.current = event.shiftKey
                }}
              >
                <Checkbox
                  aria-label={`Select ${row.title}`}
                  checked={selected.has(row.id)}
                  onCheckedChange={(checked) => toggle(row, checked)}
                />
              </td>
            )}
            <td>
              <img
                src={`https://i.ytimg.com/vi/${row.id}/default.jpg`}
                alt=""
                loading="lazy"
                className="aspect-video w-16 rounded-md bg-muted object-cover"
                onError={(event) => {
                  event.currentTarget.style.visibility = "hidden"
                }}
              />
            </td>
            <td>
              <a
                href={`/watch/${row.id}`}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-sm wrap-break-word focus-ring hover:underline"
              >
                <HighlightedTitle title={row.title} spans={row.matches} />
              </a>
              {row.type !== "stream" && (
                <span className="ml-2 text-xs text-muted-foreground">
                  {row.type}
                </span>
              )}
              {/* Narrower windows have no room for these as columns. */}
              <div className="text-xs text-muted-foreground xl:hidden">
                {row.channel.english_name || row.channel.name} ·{" "}
                {row.available_at?.slice(0, 10)}
              </div>
            </td>
            <td className="max-w-40 truncate max-xl:hidden">
              {row.channel.english_name || row.channel.name}
            </td>
            <td className="whitespace-nowrap tabular-nums max-xl:hidden">
              {row.available_at?.slice(0, 10) ?? "—"}
            </td>
            <td>
              {row.current_topic_id ?? (
                <span className="text-muted-foreground">—</span>
              )}
            </td>
            <td>
              {row.manual ? (
                <CheckIcon role="img" aria-label="Manually tagged" />
              ) : (
                <span className="text-muted-foreground">—</span>
              )}
            </td>
            {topic && (
              <td>
                <Winner row={row} topic={topic} />
              </td>
            )}
          </tr>
        ))}
      </tbody>
    </table>
  )
}
