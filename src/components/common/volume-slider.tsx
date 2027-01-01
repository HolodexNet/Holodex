import { useEffect, useRef } from "react"
import { Slider } from "@base-ui/react/slider"
import { cn } from "cn"

const WHEEL_STEP = 5

function insideScroller(element: HTMLElement) {
  const { body, defaultView } = element.ownerDocument
  for (let e = element.parentElement; e && e !== body; e = e.parentElement) {
    if (
      e.scrollHeight > e.clientHeight &&
      /auto|scroll/.test(defaultView!.getComputedStyle(e).overflowY)
    )
      return true
  }
  return false
}

export function VolumeSlider({
  value,
  onChange,
  onCommit,
  label,
  bubble = "top",
  className,
}: {
  value: number
  onChange: (value: number) => void
  onCommit?: (value: number) => void
  label: string
  /** Where the readout goes; "bottom" for sliders at the top of a clipped box. */
  bubble?: "top" | "bottom"
  className?: string
}) {
  const root = useRef<HTMLDivElement>(null)
  const latest = useRef({ value, onChange })
  useEffect(() => {
    latest.current = { value, onChange }
  })

  // React's onWheel is passive, so it cannot keep the page from scrolling.
  useEffect(() => {
    const element = root.current
    if (!element) return
    const wheel = (event: WheelEvent) => {
      // Scrolling past in a list must not change the volume.
      if (!event.deltaY || insideScroller(element)) return
      event.preventDefault()
      const { value, onChange } = latest.current
      const next = value - Math.sign(event.deltaY) * WHEEL_STEP
      const clamped = Math.min(100, Math.max(0, next))
      if (clamped !== value) onChange(clamped)
    }
    element.addEventListener("wheel", wheel, { passive: false })
    return () => element.removeEventListener("wheel", wheel)
  }, [])

  return (
    <Slider.Root
      ref={root}
      value={value}
      onValueChange={(next) => onChange(next as number)}
      onValueCommitted={(next) => onCommit?.(next as number)}
      className={cn("group/volume", className)}
    >
      <Slider.Control className="flex h-7 w-full cursor-pointer touch-none items-center select-none">
        <Slider.Track className="h-1 w-full rounded-full bg-foreground/12 transition-[height] duration-150 group-hover/volume:h-1.5 data-dragging:h-1.5">
          <Slider.Indicator className="rounded-full bg-foreground/60 transition-colors duration-150 group-hover/volume:bg-primary group-has-focus-visible/volume:bg-primary data-dragging:bg-primary" />
          <Slider.Thumb
            getAriaLabel={() => label}
            getAriaValueText={(_, current) => `${current}%`}
            className="group/thumb size-3 outline-none"
          >
            <span className="block size-full scale-0 rounded-full bg-white shadow-[0_1px_4px_#0006] ring-1 ring-black/10 transition-[scale,box-shadow] duration-150 group-hover/volume:scale-100 group-has-focus-visible/thumb:scale-100 group-has-focus-visible/thumb:ring-3 group-has-focus-visible/thumb:ring-ring/50 group-data-dragging/thumb:scale-125 pointer-coarse:scale-100" />
            <span
              aria-hidden="true"
              className={cn(
                "pointer-events-none absolute left-1/2 z-10 -translate-x-1/2 rounded-md bg-foreground px-1.5 py-0.5 text-[10px] font-semibold text-background tabular-nums opacity-0 transition-[opacity,translate] duration-150 group-hover/volume:translate-y-0 group-hover/volume:opacity-100 group-has-focus-visible/thumb:translate-y-0 group-has-focus-visible/thumb:opacity-100 group-data-dragging/thumb:translate-y-0 group-data-dragging/thumb:opacity-100",
                bubble === "top"
                  ? "bottom-full mb-1.5 translate-y-1"
                  : "top-full mt-1.5 -translate-y-1"
              )}
            >
              {value}
            </span>
          </Slider.Thumb>
        </Slider.Track>
      </Slider.Control>
    </Slider.Root>
  )
}
