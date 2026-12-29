type Unit = "day" | "week" | "month" | "year"

export interface DateSuggestion {
  /** `YYYY-MM-DD` */
  date: string
  /** "3 weeks ago"; empty when the date itself was typed. */
  label: string
}

const UNITS: Unit[] = ["day", "week", "month", "year"]
const PRESETS: [number, Unit][] = [
  [0, "day"],
  [1, "day"],
  [1, "week"],
  [1, "month"],
  [3, "month"],
  [1, "year"],
]
const MIN_YEAR = 2000

const TYPED_DATE_RE =
  /^(\d{4})(?:年|[-/.年](\d{1,2})(?:月|[-/.月](\d{1,2})日?)?)?$/

export function toDay(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0")
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

function fromDay(day: string): Date {
  const [y, m, d] = day.split("-").map(Number)
  return new Date(y, m - 1, d)
}

export function daysBefore(today: Date, days: number): Date {
  return new Date(today.getFullYear(), today.getMonth(), today.getDate() - days)
}

function before(today: Date, amount: number, unit: Unit): Date {
  if (unit === "day") return daysBefore(today, amount)
  if (unit === "week") return daysBefore(today, amount * 7)
  const year = today.getFullYear()
  const month = today.getMonth() - amount * (unit === "year" ? 12 : 1)
  // The 31st has no counterpart in shorter months.
  const lastDay = new Date(year, month + 1, 0).getDate()
  return new Date(year, month, Math.min(today.getDate(), lastDay))
}

/** Reads `2024`, `2024-05` or `2024/5/1`; short forms span the whole period. */
function typedDate(input: string, edge: "from" | "to"): string | null {
  const match = TYPED_DATE_RE.exec(input.replace(/[-/.]$/, ""))
  if (!match) return null
  const [year, month, day] = match.slice(1).map((n) => n && Number(n))
  if (!year || year < MIN_YEAR) return null
  if (month === undefined)
    return edge === "from" ? `${year}-01-01` : `${year}-12-31`
  if (!month || month > 12) return null
  const lastDay = new Date(year, month, 0).getDate()
  if (day === undefined)
    return toDay(new Date(year, month - 1, edge === "from" ? 1 : lastDay))
  if (!day || day > lastDay) return null
  return toDay(new Date(year, month - 1, day))
}

const normalize = (text: string) =>
  text.normalize("NFKC").replace(/’/g, "'").replace(/\s+/g, "").toLowerCase()

/**
 * Dates matching what was typed after `from:` or `to:`, either as a date or in
 * words ("3 weeks ago", "last month"), in the given language or English.
 */
export function suggestDates(
  input: string,
  edge: "from" | "to",
  locale: string,
  today = new Date()
): DateSuggestion[] {
  const typed = normalize(input)
  const exact = typedDate(typed, edge)
  if (exact) return [{ date: exact, label: "" }]

  const amount = /\d+/.exec(typed)?.[0]
  const steps = amount
    ? UNITS.map((unit): [number, Unit] => [Number(amount), unit])
    : PRESETS
  const formats = [locale, "en"].flatMap((lang) =>
    (["auto", "always"] as const).map(
      (numeric) => new Intl.RelativeTimeFormat(lang, { numeric })
    )
  )

  const out: DateSuggestion[] = []
  for (const [count, unit] of steps) {
    const day = before(today, count, unit)
    if (!(day.getFullYear() >= MIN_YEAR)) continue
    const date = toDay(day)
    if (out.some((x) => x.date === date)) continue
    const labels = formats.map((format) => format.format(-count, unit))
    if (labels.some((label) => normalize(label).includes(typed)))
      out.push({ date, label: labels[0] })
  }
  return out
}

export function formatDay(day: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(
    fromDay(day)
  )
}

export function formatDayRange(
  from: string,
  to: string,
  locale: string
): string {
  return new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).formatRange(
    fromDay(from),
    fromDay(to)
  )
}
