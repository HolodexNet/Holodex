import { create } from "zustand"
import { persist } from "zustand/middleware"

/** Chromium only, and not in TypeScript's DOM types. */
interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<unknown>
}

export type UpdateMessage = { en: string; [lang: string]: string }

const DAY = 24 * 60 * 60_000

interface PwaStore {
  /** A newer version of the site is downloaded and waiting. */
  updateReady: boolean
  /** What that version changes, by language, if it says so. */
  updateMessage: UpdateMessage | null
  /** The browser's own install dialog, which can be opened once. */
  installPrompt: BeforeInstallPromptEvent | null
  iosGuideOpen: boolean
  /** When to next suggest installing; 0 before the first visit. */
  suggestAfter: number
  install: () => void
  snoozeSuggestion: (days: number) => void
}

export const usePwa = create<PwaStore>()(
  persist(
    (set, get) => ({
      updateReady: false,
      updateMessage: null,
      installPrompt: null,
      iosGuideOpen: false,
      suggestAfter: 0,
      install: () => {
        const { installPrompt } = get()
        if (!installPrompt) {
          set({ iosGuideOpen: true })
          return
        }
        set({ installPrompt: null })
        void installPrompt.prompt()
      },
      snoozeSuggestion: (days) =>
        set({ suggestAfter: Date.now() + days * DAY }),
    }),
    {
      name: "holodex-v3/pwa",
      version: 1,
      partialize: ({ suggestAfter }) => ({ suggestAfter }),
    }
  )
)

export const standalone =
  window.matchMedia("(display-mode: standalone)").matches ||
  (navigator as { standalone?: boolean }).standalone === true

/** iPads introduce themselves as Macs, but no Mac has a touch screen. */
const ios =
  /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)

export const isIosStandalone = ios && standalone
export const isIosBrowser = ios && !standalone

/** iOS has no install dialog to open, only steps to follow. */
export const useCanInstall = () =>
  usePwa((s) => !!s.installPrompt) || isIosBrowser

window.addEventListener("beforeinstallprompt", (event) => {
  // Keeps Android's own banner from doubling up with our suggestion.
  event.preventDefault()
  usePwa.setState({ installPrompt: event as BeforeInstallPromptEvent })
})
window.addEventListener("appinstalled", () =>
  usePwa.setState({ installPrompt: null })
)
