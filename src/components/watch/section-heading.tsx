import type { ReactNode } from "react"

/** Several of the inherited labels are lowercase, hence the first letter. */
export function SectionHeading({
  title,
  count,
  children,
}: {
  title: ReactNode
  count?: number
  /** Buttons for the section as a whole. */
  children?: ReactNode
}) {
  return (
    <div className="mb-2 flex min-h-8 items-center gap-2">
      <h2 className="min-w-0 flex-1 truncate text-sm font-semibold first-letter:uppercase">
        {title}
        {count !== undefined && (
          <span className="ml-2 font-normal text-muted-foreground tabular-nums">
            {count}
          </span>
        )}
      </h2>
      {children && (
        <div className="flex shrink-0 items-center text-muted-foreground">
          {children}
        </div>
      )}
    </div>
  )
}
