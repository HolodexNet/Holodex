import { create } from "zustand"

import { BackendMonitor, type Reach } from "@/lib/backend-monitor"

interface BackendStore {
  offline: boolean
  checkedAt: number
  /** Whether the viewer has already been told about this outage. */
  acknowledged: boolean
}

export const useBackend = create<BackendStore>(() => ({
  offline: false,
  checkedAt: 0,
  acknowledged: false,
}))

const PROBE_TIMEOUT = 10_000

/**
 * Cloudflare answers for a backend that is gone, with a 5xx of its own or with
 * the app's HTML. Any other status came from the backend.
 */
function isAnswer(res: Response): boolean {
  const html = res.headers.get("content-type")?.includes("text/html")
  return res.status < 500 && !(res.ok && html)
}

async function probe(): Promise<Reach> {
  try {
    const res = await fetch("/api/v2/live?limit=1", {
      cache: "no-store",
      signal: AbortSignal.timeout(PROBE_TIMEOUT),
    })
    return isAnswer(res) ? "up" : "down"
  } catch {
    // Static files outlive the backend, so losing those too means that it is
    // this device's connection that is gone.
    return fetch("/robots.txt", {
      method: "HEAD",
      cache: "no-store",
      signal: AbortSignal.timeout(PROBE_TIMEOUT),
    }).then(
      () => "down",
      () => "unknown"
    )
  }
}

const monitor = new BackendMonitor({
  probe,
  onCheck: (offline, checkedAt) =>
    useBackend.setState(
      offline
        ? { offline, checkedAt }
        : { offline, checkedAt, acknowledged: false }
    ),
  intervalMs: 5 * 60_000,
  confirmMs: 3_000,
  cooldownMs: 30_000,
})

export const checkBackend = () => monitor.check()

/** `fetch` for API routes, whose outcome shows whether the backend is there. */
export async function apiFetch(
  url: string,
  init: RequestInit
): Promise<Response> {
  try {
    const res = await fetch(url, init)
    monitor.observe(isAnswer(res))
    return res
  } catch (error) {
    if (!init.signal?.aborted) monitor.observe(false)
    throw error
  }
}

// Timers stop while a device sleeps, so a returning viewer gets a fresh answer.
const wake = () => {
  if (monitor.offline && !document.hidden) monitor.recheck()
}
window.addEventListener("online", wake)
document.addEventListener("visibilitychange", wake)
