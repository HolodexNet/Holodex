import {
  withoutReplaced,
  type Token,
  type TokenRules,
} from "../search-input.ts"
import {
  MUSIC_SEARCH_SORTS,
  MUSIC_SEARCH_TYPES,
  type MusicSearchSort,
  type MusicSearchType,
} from "./types.ts"

export interface MusicSearchState {
  q: string
  song: string
  artist: string
  channels: string[]
  org: string
  suborgs: string[]
  type: MusicSearchType | ""
  from: string
  to: string
  /** Empty means the order used last. */
  sort: MusicSearchSort | ""
}

/** Clears every refinement beyond the words, type and sort. */
export const NO_MUSIC_FILTERS = {
  song: "",
  artist: "",
  channels: [],
  org: "",
  suborgs: [],
  from: "",
  to: "",
} satisfies Partial<MusicSearchState>

export const emptyMusicSearch = (): MusicSearchState => ({
  ...NO_MUSIC_FILTERS,
  q: "",
  type: "",
  sort: "",
})

export const hasMusicFilters = (state: MusicSearchState) =>
  state.channels.length > 0 ||
  !!(state.song || state.artist || state.org || state.from || state.to)

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

/**
 * A channel already implies its organization, and a sub-organization means
 * nothing without the organization it belongs to.
 */
function normalize(state: MusicSearchState): MusicSearchState {
  const org = state.channels.length ? "" : state.org
  return { ...state, org, suborgs: org ? state.suborgs : [] }
}

export function parseMusicSearch(params: URLSearchParams): MusicSearchState {
  const text = (key: string) => params.get(key)?.trim() ?? ""
  const list = (key: string) => [
    ...new Set(text(key).split("\n").filter(Boolean)),
  ]
  const date = (key: string) => (DATE_RE.test(text(key)) ? text(key) : "")
  return normalize({
    q: text("q"),
    song: text("song"),
    artist: text("artist"),
    channels: list("channelId"),
    org: text("org"),
    suborgs: list("suborg"),
    type: MUSIC_SEARCH_TYPES.find((x) => x === text("type")) ?? "",
    from: date("from"),
    to: date("to"),
    sort: MUSIC_SEARCH_SORTS.find((x) => x === text("sort")) ?? "",
  })
}

export function toMusicSearchParams(state: MusicSearchState): URLSearchParams {
  const { channels, suborgs, ...rest } = normalize(state)
  const params = new URLSearchParams()
  const values = {
    ...rest,
    channelId: channels.join("\n"),
    suborg: suborgs.join("\n"),
  }
  for (const [key, value] of Object.entries(values))
    if (value) params.set(key, value)
  return params
}

export function musicSearchHref(state: MusicSearchState): string {
  const params = toMusicSearchParams(state)
  return params.size ? `/music/search?${params}` : "/music/search"
}

export const MUSIC_CATEGORIES = [
  "search",
  "song",
  "artist",
  "channel",
  "org",
  "suborg",
  "type",
  "from",
  "to",
] as const

export type MusicCategory = (typeof MUSIC_CATEGORIES)[number]
export type MusicToken = Token<MusicCategory>

const REPEATABLE = new Set<MusicCategory>(["channel", "suborg"])

export const MUSIC_TOKENS: TokenRules<MusicCategory> = {
  categories: MUSIC_CATEGORIES,
  aliases: [
    ["search", "search"],
    ["song", "song"],
    ["title", "song"],
    ["artist", "artist"],
    ["channel", "channel"],
    ["vtuber", "channel"],
    ["org", "org"],
    ["suborg", "suborg"],
    ["type", "type"],
    ["from", "from"],
    ["since", "from"],
    ["to", "to"],
    ["until", "to"],
  ],
  text: new Set(["search", "song", "artist"]),
  add(tokens, token) {
    let rest = withoutReplaced(tokens, token, REPEATABLE)
    if (token.category === "channel")
      rest = rest.filter((x) => x.category !== "org" && x.category !== "suborg")
    if (token.category === "org")
      rest = rest.filter(
        (x) => x.category !== "channel" && x.category !== "suborg"
      )
    return [...rest, token]
  },
  remove: (tokens, token) =>
    tokens.filter(
      (x) =>
        x !== token && !(token.category === "org" && x.category === "suborg")
    ),
}

/** The words come last, so Backspace reaches them first. */
export function musicTokensOf(state: MusicSearchState): MusicToken[] {
  const tokens: MusicToken[] = []
  const push = (category: MusicCategory, ...values: string[]) => {
    for (const value of values) if (value) tokens.push({ category, value })
  }
  push("channel", ...state.channels)
  push("org", state.org)
  push("suborg", ...state.suborgs)
  push("type", state.type)
  push("from", state.from)
  push("to", state.to)
  push("artist", state.artist)
  push("song", state.song)
  push("search", state.q)
  return tokens
}

/** `base` with every filter replaced by the given ones; the sort stays. */
export function withMusicTokens(
  base: MusicSearchState,
  tokens: MusicToken[]
): MusicSearchState {
  const all = (category: MusicCategory) =>
    tokens.filter((x) => x.category === category).map((x) => x.value)
  const one = (category: MusicCategory) => all(category)[0] ?? ""
  return {
    ...base,
    q: one("search"),
    song: one("song"),
    artist: one("artist"),
    channels: all("channel"),
    org: one("org"),
    suborgs: all("suborg"),
    type: one("type") as MusicSearchState["type"],
    from: one("from"),
    to: one("to"),
  }
}
