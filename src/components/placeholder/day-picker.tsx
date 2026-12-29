import { useMemo, useRef, useState, type KeyboardEvent } from "react"
import { cn } from "cn"

import { CaretLeftIcon, CaretRightIcon } from "@/components/icons"
import { Button } from "@/components/ui/button"
import { intlLocale, useT } from "@/lib/i18n"
import { addDays, monthDays, shiftMonth } from "@/lib/placeholder"

const monthOf = (day: string) => day.slice(0, 7)
const toDate = (day: string) => new Date(`${day}T00:00Z`)

/** 0 for Sunday, which is also the answer where the browser doesn't know. */
function firstWeekday(locale: string): number {
  const info = new Intl.Locale(locale) as unknown as {
    getWeekInfo?: () => { firstDay: number }
    weekInfo?: { firstDay: number }
  }
  return ((info.getWeekInfo?.() ?? info.weekInfo)?.firstDay ?? 0) % 7
}

/** A month at a glance, with a dot on days that already have something. */
export function DayPicker({
  value,
  onChange,
  today,
  min,
  marked,
}: {
  /** `YYYY-MM-DD`, like every day here. */
  value: string
  onChange: (day: string) => void
  today: string
  /** The first day that can be picked. */
  min: string
  marked: ReadonlySet<string>
}) {
  const { t, lang } = useT()
  const locale = intlLocale(lang)
  const gridRef = useRef<HTMLDivElement>(null)
  const [month, setMonth] = useState(monthOf(value))
  const [followed, setFollowed] = useState(value)
  if (followed !== value) {
    setFollowed(value)
    setMonth(monthOf(value))
  }

  const formats = useMemo(() => {
    const format = (options: Intl.DateTimeFormatOptions) =>
      new Intl.DateTimeFormat(locale, { ...options, timeZone: "UTC" })
    return {
      month: format({ month: "long", year: "numeric" }),
      weekday: format({ weekday: "narrow" }),
      full: format({ dateStyle: "full" }),
    }
  }, [locale])
  const days = useMemo(
    () => monthDays(month, firstWeekday(locale)),
    [month, locale]
  )
  // One day takes the Tab key; the arrows go on from there.
  const tabStop = days.includes(value)
    ? value
    : days.find((day) => day >= min && monthOf(day) === month)

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>, day: string) => {
    const step = {
      ArrowLeft: -1,
      ArrowRight: 1,
      ArrowUp: -7,
      ArrowDown: 7,
    }[event.key]
    if (!step) return
    event.preventDefault()
    const next = addDays(day, step)
    if (next < min) return
    onChange(next)
    requestAnimationFrame(() =>
      gridRef.current
        ?.querySelector<HTMLElement>(`[data-day="${next}"]`)
        ?.focus()
    )
  }

  return (
    <div role="group" aria-label={t("placeholderForm.date")}>
      <div className="mb-2 flex items-center gap-1">
        <span aria-live="polite" className="flex-1 pl-2 text-sm font-semibold">
          {formats.month.format(toDate(`${month}-01`))}
        </span>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={t("placeholderForm.previousMonth")}
          disabled={month <= monthOf(min)}
          onClick={() => setMonth(shiftMonth(month, -1))}
        >
          <CaretLeftIcon />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={t("placeholderForm.nextMonth")}
          onClick={() => setMonth(shiftMonth(month, 1))}
        >
          <CaretRightIcon />
        </Button>
      </div>
      <div
        aria-hidden="true"
        className="grid grid-cols-7 pb-1 text-center text-xs text-muted-foreground"
      >
        {days.slice(0, 7).map((day) => (
          <span key={day}>{formats.weekday.format(toDate(day))}</span>
        ))}
      </div>
      <div ref={gridRef} className="grid grid-cols-7 gap-0.5">
        {days.map((day) => {
          const selected = day === value
          const label = formats.full.format(toDate(day))
          return (
            <button
              key={day}
              type="button"
              data-day={day}
              tabIndex={day === tabStop ? 0 : -1}
              disabled={day < min}
              aria-pressed={selected}
              aria-current={day === today ? "date" : undefined}
              aria-label={
                marked.has(day)
                  ? t("placeholderForm.busyDay", { day: label })
                  : label
              }
              onClick={() => onChange(day)}
              onKeyDown={(event) => onKeyDown(event, day)}
              className={cn(
                "relative flex h-9 items-center justify-center rounded-lg text-sm tabular-nums focus-ring transition-colors disabled:opacity-35",
                selected
                  ? "bg-primary font-semibold text-primary-foreground"
                  : "enabled:hover:bg-muted",
                !selected && day === today && "font-semibold text-brand",
                !selected &&
                  monthOf(day) !== month &&
                  "text-muted-foreground/60"
              )}
            >
              {Number(day.slice(8))}
              {marked.has(day) && (
                <span
                  className={cn(
                    "absolute bottom-1 size-1 rounded-full",
                    selected ? "bg-primary-foreground" : "bg-complement"
                  )}
                />
              )}
            </button>
          )
        })}
      </div>
    </div>
  )
}
