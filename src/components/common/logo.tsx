import { useId } from "react"
import { cn } from "cn"

/** Rounded play-triangle paths of the mark, in the `-2 -2 28 30` viewBox. */
export const LOGO_BACK_PATH =
  "M4.5 2a2 2 0 0 1 3-1.7L23 9.6a2 2 0 0 1 0 3.5L7.6 22.4a2 2 0 0 1-3-1.7V2Z"
export const LOGO_FRONT_PATH =
  "M0 2A2 2 0 0 1 3 .3l15.5 9.3a2 2 0 0 1 0 3.5L3.1 22.4A2 2 0 0 1 0 20.7V2Z"

/** Outline-only rendition of the mark. Past a `strokeWidth` of 4 it clips. */
export function LogoOutline({
  className,
  strokeWidth = 1.6,
}: {
  className?: string
  strokeWidth?: number
}) {
  return (
    <svg
      viewBox="-2 -2 28 30"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      fill="none"
      strokeLinejoin="round"
      strokeWidth={strokeWidth}
      className={className}
    >
      <path d={LOGO_BACK_PATH} className="stroke-primary" />
      <path d={LOGO_FRONT_PATH} className="stroke-complement" />
    </svg>
  )
}

/** The solid marks of `LogoPattern`, scattered by hand: [column, row]. */
const SOLID_MARKS = [
  [2, 0],
  [10, 0],
  [3, 1],
  [12, 2],
  [7, 3],
  [0, 4],
  [5, 5],
  [13, 5],
  [6, 6],
  [9, 7],
  [15, 7],
  [1, 9],
  [11, 9],
  [4, 10],
  [8, 10],
  [12, 10],
] as const

function PatternMark({
  column,
  row,
  solid,
}: {
  column: number
  row: number
  solid?: boolean
}) {
  return (
    <path
      d={LOGO_FRONT_PATH}
      transform={`translate(${5 + column * 20} ${4 + row * 20}) scale(.5)`}
      stroke="currentColor"
      strokeWidth="2"
      fill={solid ? "currentColor" : "none"}
      className={column % 2 ? "text-complement" : "text-primary"}
    />
  )
}

/**
 * A seamless tile of small marks in the two brand colours, a few of them solid.
 * Marks sit on a 20px grid wherever column + row is even.
 */
export function LogoPattern({ className }: { className?: string }) {
  const id = "tile" + useId().replace(/[^a-zA-Z0-9_-]/g, "")
  const shared = {
    patternUnits: "userSpaceOnUse",
    patternTransform: "rotate(-12)",
  } as const
  return (
    <svg aria-hidden="true" className={className}>
      <defs>
        <pattern id={id} width="40" height="40" {...shared}>
          <PatternMark column={0} row={0} />
          <PatternMark column={1} row={1} />
        </pattern>
        {/* Much larger, so the scatter doesn't visibly repeat. */}
        <pattern id={`${id}-solid`} width="320" height="240" {...shared}>
          {SOLID_MARKS.map(([column, row]) => (
            <PatternMark
              key={`${column}-${row}`}
              column={column}
              row={row}
              solid
            />
          ))}
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#${id})`} />
      <rect width="100%" height="100%" fill={`url(#${id}-solid)`} />
    </svg>
  )
}

/** The Holodex mark: the primary colour behind its computed complement. */
export function Logo({ className }: { className?: string }) {
  // Unique gradient id so multiple logos on a page don't collide.
  const front = "logo" + useId().replace(/[^a-zA-Z0-9_-]/g, "")
  return (
    <svg
      viewBox="-2 -2 28 30"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={cn("size-6", className)}
    >
      <defs>
        <linearGradient
          id={front}
          x1="-4.4"
          y1="2.8"
          x2="19.5"
          y2="11.3"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="var(--complement)" />
          <stop
            offset="1"
            stopColor="color-mix(in oklch, var(--complement), var(--primary) 35%)"
            stopOpacity=".8"
          />
        </linearGradient>
      </defs>
      <path d={LOGO_BACK_PATH} className="fill-primary" />
      <path d={LOGO_FRONT_PATH} fill={`url(#${front})`} />
    </svg>
  )
}
