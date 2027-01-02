import { useBackend } from "@/stores/backend"
import { isIosStandalone, type UpdateMessage } from "@/stores/pwa"

const UPDATE_CHECK_MS = 60 * 60_000
const RESUME_COOLDOWN_MS = 15 * 60_000
const REPLY_TIMEOUT_MS = 5000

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

/** Asks the new version what it changes. Workers of older builds never answer. */
function readUpdateMessage(): Promise<UpdateMessage | null> {
  return new Promise((resolve) => {
    const { port1, port2 } = new MessageChannel()
    port1.onmessage = ({ data }: MessageEvent<UpdateMessage>) => {
      // The same text as this build's own was announced by an earlier update.
      const isNew = data.en !== "" && data.en !== __OWN_UPDATE_MESSAGE__
      resolve(isNew ? data : null)
    }
    setTimeout(() => resolve(null), REPLY_TIMEOUT_MS)
    const worker = registration?.waiting ?? navigator.serviceWorker.controller
    worker?.postMessage({ type: "UPDATE_MESSAGE" }, [port2])
  })
}

/**
 * Keeps the site itself on this device. A new version waits until every tab is
 * closed or the viewer asks for it, so it never reloads a page by itself.
 */
export async function registerServiceWorker(
  onUpdateReady: (message: UpdateMessage | null) => void
) {
  if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return
  const workers = navigator.serviceWorker
  const offerUpdate = async () => onUpdateReady(await readUpdateMessage())

  workers.addEventListener("controllerchange", () => {
    if (reloading) window.location.reload()
    // Another tab updated. This one runs on, but offer it the same.
    else void offerUpdate()
  })

  try {
    const current = await workers.register("/sw.js")
    registration = current
    const announce = () => {
      if (current.waiting && current.active) void offerUpdate()
    }
    const watchInstall = () =>
      current.installing?.addEventListener("statechange", announce)
    current.addEventListener("updatefound", watchInstall)
    // The install may have started before register() resolved.
    watchInstall()
    announce()

    let lastCheck = Date.now()
    let checking = false
    const checkForUpdate = async () => {
      if (document.hidden || checking || current.installing) return
      if (current.waiting) {
        announce()
        return
      }
      // While holodex.net is served by the stand-in site (see mini/README.md),
      // its /sw.js reloads every open tab into it. Don't go and fetch that.
      if (!navigator.onLine || useBackend.getState().offline) return
      if (Date.now() - lastCheck < RESUME_COOLDOWN_MS) return
      lastCheck = Date.now()
      checking = true
      try {
        await current.update()
      } catch {
        // A connection can drop mid-check. Try again on the next wake or timer.
      } finally {
        checking = false
      }
    }

    setInterval(checkForUpdate, UPDATE_CHECK_MS)
    // A Home Screen app can resume without another load, with its timers paused.
    if (isIosStandalone) {
      document.addEventListener("visibilitychange", checkForUpdate)
      window.addEventListener("pageshow", (event) => {
        if (event.persisted) void checkForUpdate()
      })
      window.addEventListener("online", checkForUpdate)
      useBackend.subscribe((state, previous) => {
        if (previous.offline && !state.offline) void checkForUpdate()
      })
    }
    for (const name of LEGACY_CACHES) void caches.delete(name)
  } catch (error) {
    console.warn("Service worker registration failed", error)
  }
}
