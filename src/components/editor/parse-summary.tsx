import { OPS_LIMIT, type ParsedLines } from "@/lib/editor/ops-parse"

/** What was understood from a Quick Ops box, before anything is sent. */
export function ParseSummary({
  count,
  duplicates,
  invalid,
}: {
  count: number
  duplicates: number
  invalid: ParsedLines["invalid"]
}) {
  const excess = count - OPS_LIMIT
  return (
    <div className="text-sm" aria-live="polite">
      <p className="text-muted-foreground tabular-nums">
        {count} valid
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
  )
}
