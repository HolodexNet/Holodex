import { useEffect, useState } from "preact/hooks"

/** `Date.now()` that re-renders every `everyMs` while the tab is visible. */
export function useNow(everyMs = 30_000): number {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const tick = () => setNow(Date.now())
    const timer = setInterval(() => document.hidden || tick(), everyMs)
    // Timers are throttled in background tabs; catch up on return.
    document.addEventListener("visibilitychange", tick)
    return () => {
      clearInterval(timer)
      document.removeEventListener("visibilitychange", tick)
    }
  }, [everyMs])
  return now
}
