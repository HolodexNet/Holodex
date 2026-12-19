/**
 * The scheduled window: 1 PM to 5 PM PT on Dec 19, 2026 (PST, UTC-8). Stored
 * as UTC instants so every visitor sees it in their own time zone.
 */
export const MAINTENANCE_START = Date.UTC(2026, 11, 19, 21, 0)
export const MAINTENANCE_END = Date.UTC(2026, 11, 20, 1, 0)

/** Formats an instant in the visitor's time zone, e.g. "Dec 19, 9:00 PM UTC". */
export function formatLocal(timestamp: number, locale?: string): string {
  try {
    return new Intl.DateTimeFormat(locale, {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
      timeZoneName: "short",
    }).format(timestamp)
  } catch {
    return new Date(timestamp).toUTCString()
  }
}

/** "Dec 19, 1:00 PM PST to Dec 19, 5:00 PM PST" in the visitor's zone. */
export function formatWindow(locale?: string): string {
  return `${formatLocal(MAINTENANCE_START, locale)} – ${formatLocal(MAINTENANCE_END, locale)}`
}
