import { useState } from "react"
import { cn } from "cn"

import {
  CaretRightIcon,
  CheckCircleIcon,
  XCircleIcon,
} from "@/components/icons"
import { Textarea } from "@/components/ui/textarea"
import {
  sampleLines,
  type TestSamples as Samples,
} from "@/lib/editor/lab-state"
import type { Span } from "@/lib/editor/types"
import { HighlightedTitle } from "./highlighted-title"

/** Titles that should and should not match, checked by the server each run. */
export function TestTitles({
  samples,
  onChange,
  tested,
  results,
}: {
  samples: Samples
  onChange: (samples: Samples) => void
  /** The titles the last run sent, in the order of `results`. */
  tested: string[]
  results: Span[][] | undefined
}) {
  const [open, setOpen] = useState(false)
  const expected = new Map(
    sampleLines(samples).map((sample) => [sample.title, sample.expected])
  )
  const checked = (results ?? []).flatMap((spans, index) => {
    const title = tested[index]
    const should = expected.get(title)
    return should === undefined
      ? []
      : [{ title, spans, pass: spans.length > 0 === should }]
  })
  const failed = checked.filter((entry) => !entry.pass).length

  return (
    <section>
      <button
        type="button"
        aria-expanded={open}
        className="flex items-center gap-1.5 rounded-sm text-sm font-medium focus-ring"
        onClick={() => setOpen(!open)}
      >
        <CaretRightIcon
          className={cn("size-4 transition-transform", open && "rotate-90")}
        />
        Add example test titles
        {checked.length > 0 && (
          <span
            className={cn(
              "font-normal tabular-nums",
              failed ? "text-destructive" : "text-muted-foreground"
            )}
          >
            ({checked.length - failed} pass · {failed} fail)
          </span>
        )}
      </button>
      {open && (
        <div className="mt-2 grid gap-3">
          <div className="grid grid-cols-2 gap-3">
            {(
              [
                ["match", "Should match"],
                ["reject", "Should not match"],
              ] as const
            ).map(([key, label]) => (
              <label key={key} className="grid gap-1 text-xs">
                <span className="text-muted-foreground">
                  {label}. Enter one title per line
                </span>
                <Textarea
                  value={samples[key]}
                  onChange={(event) =>
                    onChange({ ...samples, [key]: event.target.value })
                  }
                />
              </label>
            ))}
          </div>
          {checked.length > 0 && (
            <ul className="grid gap-1 text-sm">
              {checked.map((entry, index) => (
                <li key={index} className="flex items-start gap-2">
                  {entry.pass ? (
                    <CheckCircleIcon
                      aria-label="Pass"
                      className="mt-0.5 size-4 shrink-0 text-emerald-600 dark:text-emerald-400"
                    />
                  ) : (
                    <XCircleIcon
                      aria-label="Fail"
                      className="mt-0.5 size-4 shrink-0 text-destructive"
                    />
                  )}
                  <span className="wrap-break-word">
                    <HighlightedTitle title={entry.title} spans={entry.spans} />
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  )
}
