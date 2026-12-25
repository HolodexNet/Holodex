import { useEffect, useState } from "preact/hooks"
import { LIVE_PATH, type LiveData } from "../../shared/live.ts"

/**
 * Where live data comes from. Overridable at build time (VITE_LIVE_URL) so the
 * file can be served from a cached R2 custom domain instead of the worker.
 */
const LIVE_URL: string = import.meta.env.VITE_LIVE_URL || LIVE_PATH

/**
 * Background refreshes are rare to save power and requests. A manual refresh
 * always fetches; the server caps its cache at 3 minutes, so that is as stale
 * as a manual refresh can be.
 */
export const AUTO_REFRESH_MS = 20 * 60_000

export interface LiveState {
  data: LiveData | null
  error: string | null
  loading: boolean
  /** Epoch ms of the last successful fetch. */
  fetchedAt: number
}

let state: LiveState = { data: null, error: null, loading: false, fetchedAt: 0 }
const listeners = new Set<(next: LiveState) => void>()
let timer: ReturnType<typeof setTimeout> | undefined
let dueAt = 0
let inflight: Promise<void> | null = null

function setState(patch: Partial<LiveState>) {
  state = { ...state, ...patch }
  listeners.forEach((listener) => listener(state))
}

function schedule() {
  clearTimeout(timer)
  if (!listeners.size || document.hidden) return
  timer = setTimeout(() => void refreshLive(), Math.max(dueAt - Date.now(), 0))
}

/** Fetches now, sharing a request already in flight; the next auto refresh moves 20 minutes out. */
export function refreshLive(): Promise<void> {
  inflight ??= (async () => {
    setState({ loading: true })
    try {
      const response = await fetch(LIVE_URL)
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      const data = (await response.json()) as LiveData
      setState({ data, error: null, loading: false, fetchedAt: Date.now() })
    } catch (error) {
      setState({
        error: (error as Error).message || "Network error",
        loading: false,
      })
    } finally {
      inflight = null
      dueAt = Date.now() + AUTO_REFRESH_MS
      schedule()
    }
  })()
  return inflight
}

function onVisibility() {
  if (document.hidden) clearTimeout(timer)
  else schedule()
}

/** Live data, refreshed in the background only while mounted and visible. */
export function useLiveData(): LiveState & { refresh: () => Promise<void> } {
  const [current, setCurrent] = useState(state)
  useEffect(() => {
    listeners.add(setCurrent)
    setCurrent(state)
    if (listeners.size === 1) {
      document.addEventListener("visibilitychange", onVisibility)
      if (!state.data || Date.now() >= dueAt) void refreshLive()
      else schedule()
    }
    return () => {
      listeners.delete(setCurrent)
      if (!listeners.size) {
        clearTimeout(timer)
        document.removeEventListener("visibilitychange", onVisibility)
      }
    }
  }, [])
  return { ...current, refresh: refreshLive }
}
