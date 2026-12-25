import { useBackend } from "@/stores/backend"

const UPDATE_CHECK_MS = 60 * 60_000

/** Left by the previous UI's worker at this address; nothing prunes them now. */
const LEGACY_CACHES = [
  "google-fonts",
  "channel-photo",
  "youtube-player",
  "holodex-statics",
  "holodex-statics-route",
]

let registration: ServiceWorkerRegistration | undefined
let reloading = false

/** Switches to the downloaded version of the site by reloading this tab. */
export function applyUpdate() {
  if (!registration?.waiting) {
    window.location.reload()
    return
  }
  reloading = true
  registration.waiting.postMessage({ type: "SKIP_WAITING" })
}

/**
 * Keeps the site itself on this device. A new version waits until every tab is
 * closed or the viewer asks for it, so it never reloads a page by itself.
 */
export async function registerServiceWorker(onUpdateReady: () => void) {
  if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return
  const workers = navigator.serviceWorker

  workers.addEventListener("controllerchange", () => {
    if (reloading) window.location.reload()
    // Another tab updated. This one runs on, but offer it the same.
    else onUpdateReady()
  })

  try {
    const current = await workers.register("/sw.js")
    registration = current
    const announce = () => {
      if (current.waiting && workers.controller) onUpdateReady()
    }
    announce()
    current.addEventListener("updatefound", () =>
      current.installing?.addEventListener("statechange", announce)
    )
    setInterval(() => {
      // While holodex.net is served by the stand-in site (see mini/README.md),
      // its /sw.js reloads every open tab into it. Don't go and fetch that.
      if (!useBackend.getState().offline) current.update().catch(() => {})
    }, UPDATE_CHECK_MS)
    for (const name of LEGACY_CACHES) void caches.delete(name)
  } catch (error) {
    console.warn("Service worker registration failed", error)
  }
}
