import { create } from "zustand"
import { persist } from "zustand/middleware"

import { DEFAULT_PRIMARY, TL_LANGS, UI_LANGS } from "@/lib/consts"
import type { ThemeGroupOverrides } from "@/lib/theme/overrides"
import {
  DEFAULT_TUNING,
  type ThemeColorOverrides,
  type ThemeTuning,
} from "@/lib/theme/palette"
import type { ChannelSummary } from "@/lib/types"
import { defined, readLegacyPrimary, readLegacyState } from "./legacy"
import { syncAcrossTabs } from "./sync"

export type ThemeMode = "light" | "dark" | "system"
export type HomeViewMode = "grid" | "list" | "denseList"
export type MusicSidebarMode = "menu" | "list"
export type DefaultPage = "home" | "favorites" | "multiview"
export type GridSize = 0 | 1 | 2
export type HeaderSize = "tall" | "small"

export interface Settings {
  /** UI language, one of UI_LANGS[].val */
  lang: string
  /** Languages of clips shown in feeds and search. */
  clipLangs: string[]
  /** Prefer a channel's English name when it has one. */
  useEnglishName: boolean
  /** Language used for the "has translations" badge on video cards. */
  liveTlLang: string
  /** Time zones shown in video timestamp tooltips. "local" follows this device. */
  timestampTimeZones: string[]

  themeMode: ThemeMode
  primaryColor: string
  /** Knobs on the palette derivation, shared by light and dark mode. */
  themeTuning: ThemeTuning
  /** Colour-group overrides per mode; members follow their group's seed. */
  themeGroupOverrides: ThemeGroupOverrides
  /** Only explicit overrides are stored; omitted colours follow the layers above. */
  themeColorOverrides: ThemeColorOverrides
  headerSize: HeaderSize

  defaultOpen: DefaultPage
  /** How Musicdex links are shown in the sidebar. */
  musicSidebarMode: MusicSidebarMode
  /** Last Musicdex visit or sidebar mode choice; 0 before the first load. */
  musicSeenAt: number
  /** Thumbnails open YouTube directly instead of the Holodex watch page. */
  redirectMode: boolean
  /** Load more results on scroll instead of on request. */
  scrollMode: boolean
  homeViewMode: HomeViewMode
  /** Combine simultaneous collaboration perspectives in live/upcoming feeds. */
  collateCollabs: boolean
  gridSize: GridSize

  hideThumbnail: boolean
  hidePlaceholder: boolean
  hideMissing: boolean
  hideCollabStreams: boolean
  /** Hide streams that have been live for more than 24 hours. */
  hide247: boolean
  ignoredTopics: string[]
  /** org name -> lowercased group names hidden from Home. */
  hiddenGroups: Record<string, string[]>
  blockedChannels: ChannelSummary[]
}

interface SettingsStore extends Settings {
  set: <K extends keyof Settings>(key: K, value: Settings[K]) => void
  /** True if this call collapsed the Musicdex links into a menu. */
  trackMusicVisit: (inMusic: boolean) => boolean
  toggleBlocked: (channel: ChannelSummary) => void
  reset: () => void
}

const ENGLISH_NAME_LANGS = new Set([
  "en",
  "es",
  "fr",
  "id",
  "pt",
  "de",
  "ru",
  "it",
])

const MUSIC_IDLE_MS = 20 * 24 * 60 * 60 * 1000

function browserLang(): string {
  return navigator.language || "en"
}

function detectUiLang(): string {
  const lang = browserLang()
  const exact = UI_LANGS.find((l) => l.val === lang)
  if (exact) return exact.val
  const short = lang.split("-")[0].toLowerCase()
  return UI_LANGS.find((l) => l.val === short)?.val ?? "en"
}

function detectContentLang(): string {
  const short = browserLang().split("-")[0].toLowerCase()
  return TL_LANGS.some((l) => l.value === short) ? short : "en"
}

function defaults(): Settings {
  const contentLang = detectContentLang()
  return {
    lang: detectUiLang(),
    clipLangs: [contentLang],
    useEnglishName: ENGLISH_NAME_LANGS.has(contentLang),
    liveTlLang: contentLang,
    timestampTimeZones: ["local", "Asia/Tokyo"],
    themeMode: "dark",
    primaryColor: DEFAULT_PRIMARY,
    themeTuning: DEFAULT_TUNING,
    themeGroupOverrides: {},
    themeColorOverrides: {},
    headerSize: "tall",
    defaultOpen: "home",
    musicSidebarMode: "list",
    musicSeenAt: 0,
    redirectMode: false,
    scrollMode: true,
    homeViewMode: "grid",
    collateCollabs: false,
    gridSize: 0,
    hideThumbnail: false,
    hidePlaceholder: false,
    hideMissing: false,
    hideCollabStreams: false,
    hide247: true,
    ignoredTopics: [],
    hiddenGroups: {},
    blockedChannels: [],
  }
}

function fromLegacy(): Partial<Settings> {
  const legacy = readLegacyState()
  const s = legacy?.settings
  if (!s) return {}
  const gridSize = legacy?.currentGridSize
  return defined<Partial<Settings>>({
    lang: UI_LANGS.some((l) => l.val === s.lang) ? s.lang : undefined,
    clipLangs: s.clipLangs,
    useEnglishName:
      s.nameProperty === undefined
        ? undefined
        : s.nameProperty === "english_name",
    liveTlLang: s.liveTlLang,
    themeMode:
      s.darkMode === undefined ? undefined : s.darkMode ? "dark" : "light",
    primaryColor: readLegacyPrimary() ?? undefined,
    defaultOpen: (["home", "favorites", "multiview"] as const).find(
      (p) => p === s.defaultOpen
    ),
    redirectMode: s.redirectMode,
    scrollMode: s.scrollMode,
    homeViewMode: (["grid", "list", "denseList"] as const).find(
      (m) => m === s.homeViewMode
    ),
    gridSize:
      gridSize === 0 || gridSize === 1 || gridSize === 2 ? gridSize : undefined,
    hideThumbnail: s.hideThumbnail,
    hidePlaceholder: s.hidePlaceholder,
    hideMissing: s.hideMissing,
    hideCollabStreams: s.hideCollabStreams,
    ignoredTopics: s.ignoredTopics,
    hiddenGroups: s.hiddenGroups,
    blockedChannels: s.blockedChannels,
  })
}

export const useSettings = create<SettingsStore>()(
  persist(
    (set, get) => ({
      ...defaults(),
      ...fromLegacy(),
      set: (key, value) => {
        set({ [key]: value } as Pick<Settings, typeof key>)
        if (key === "musicSidebarMode") set({ musicSeenAt: Date.now() })
      },
      trackMusicVisit: (inMusic) => {
        const { musicSeenAt, musicSidebarMode } = get()
        const now = Date.now()
        if (inMusic || !musicSeenAt) {
          set({ musicSeenAt: now })
          return false
        }
        const collapse =
          musicSidebarMode === "list" && now - musicSeenAt >= MUSIC_IDLE_MS
        if (collapse) set({ musicSidebarMode: "menu" })
        return collapse
      },
      toggleBlocked: (channel) =>
        set((state) => {
          const exists = state.blockedChannels.some((c) => c.id === channel.id)
          return {
            blockedChannels: exists
              ? state.blockedChannels.filter((c) => c.id !== channel.id)
              : [
                  ...state.blockedChannels,
                  {
                    id: channel.id,
                    name: channel.name,
                    english_name: channel.english_name,
                    photo: channel.photo,
                    org: channel.org,
                  },
                ],
          }
        }),
      reset: () => set(defaults()),
    }),
    {
      name: "holodex-v3/settings",
      version: 2,
      migrate: (persisted, version) => {
        const settings = persisted as SettingsStore
        // Version 1 could have saved the old off-by-default value.
        return version < 2 ? { ...settings, hide247: true } : settings
      },
    }
  )
)

syncAcrossTabs(useSettings)
