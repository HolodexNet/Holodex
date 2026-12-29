import type { SearchState, SearchType } from "./search-query.ts"

export const SEARCH_CATEGORIES = [
  "search",
  "channel",
  "org",
  "topic",
  "type",
  "from",
  "to",
  "song",
  "lang",
  "description",
  "comments",
] as const

export type SearchCategory = (typeof SEARCH_CATEGORIES)[number]

/** One filter of a search, shown as a chip in the search bar. */
export interface SearchToken {
  category: SearchCategory
  value: string
}

const REPEATABLE = new Set<SearchCategory>(["channel", "org", "topic", "lang"])
/** Comment search can't be combined with any of these. */
const VIDEO_ONLY = new Set<SearchCategory>([
  "search",
  "description",
  "from",
  "to",
  "song",
])
const TEXT = new Set<SearchCategory>(["search", "description", "comments"])

/** Categories whose value is whatever the viewer types. */
export const isTextCategory = (category: SearchCategory) => TEXT.has(category)

/** Prefixes that work in every language, next to the translated names. */
const ALIASES: [string, SearchCategory][] = [
  ["search", "search"],
  ["title", "search"],
  ["channel", "channel"],
  ["vtuber", "channel"],
  ["org", "org"],
  ["topic", "topic"],
  ["type", "type"],
  ["from", "from"],
  ["since", "from"],
  ["to", "to"],
  ["until", "to"],
  ["song", "song"],
  ["songs", "song"],
  ["has_song", "song"],
  ["lang", "lang"],
  ["language", "lang"],
  ["description", "description"],
  ["comment", "comments"],
  ["comments", "comments"],
]

export type SearchNames = Record<SearchCategory, string>

const prefixes = (names: SearchNames): [string, SearchCategory][] => [
  ...SEARCH_CATEGORIES.map((category): [string, SearchCategory] => [
    names[category].toLowerCase(),
    category,
  ]),
  ...ALIASES,
]

/** Splits `org: holo` into its category and value. */
export function readInput(
  text: string,
  names: SearchNames
): { category: SearchCategory | null; value: string } {
  const match = /^([^:：]+)[:：](.*)$/s.exec(text)
  if (match) {
    const prefix = match[1].trim().toLowerCase()
    const found = prefixes(names).find(([name]) => name === prefix)
    if (found) return { category: found[1], value: match[2].trim() }
  }
  return { category: null, value: text.trim() }
}

/** Categories whose name starts with what was typed. */
export function matchCategories(
  typed: string,
  names: SearchNames
): SearchCategory[] {
  const lower = typed.toLowerCase()
  const found = new Set(
    prefixes(names)
      .filter(([name]) => name.startsWith(lower))
      .map(([, category]) => category)
  )
  return SEARCH_CATEGORIES.filter((category) => found.has(category))
}

export const tokenKey = (token: SearchToken) =>
  `${token.category}:${token.value}`

/** Adds a filter, replacing or dropping the ones it can't sit next to. */
export function addToken(
  tokens: SearchToken[],
  token: SearchToken
): SearchToken[] {
  const { category, value } = token
  let rest = tokens.filter((x) =>
    REPEATABLE.has(category)
      ? tokenKey(x) !== tokenKey(token)
      : x.category !== category
  )
  if (category === "comments") {
    rest = rest.filter((x) => !VIDEO_ONLY.has(x.category))
  } else if (category === "search") {
    rest = rest.filter((x) => x.category !== "comments")
  } else if (VIDEO_ONLY.has(category)) {
    rest = rest.map((x) =>
      x.category === "comments" ? { category: "search", value: x.value } : x
    )
  }
  // Only clips have a language.
  if (category === "lang")
    rest = [
      ...rest.filter((x) => x.category !== "type"),
      { category: "type", value: "clip" },
    ]
  if (category === "type" && value !== "clip")
    rest = rest.filter((x) => x.category !== "lang")
  if (category === "from")
    rest = rest.filter((x) => x.category !== "to" || x.value >= value)
  if (category === "to")
    rest = rest.filter((x) => x.category !== "from" || x.value <= value)
  return [...rest, token]
}

export function removeToken(
  tokens: SearchToken[],
  token: SearchToken
): SearchToken[] {
  return tokens.filter(
    (x) => x !== token && !(token.category === "type" && x.category === "lang")
  )
}

/** The words come last, so Backspace reaches them first. */
export function tokensOf(state: SearchState): SearchToken[] {
  const tokens: SearchToken[] = []
  const push = (category: SearchCategory, ...values: string[]) => {
    for (const value of values) if (value) tokens.push({ category, value })
  }
  push("channel", ...state.channels)
  push("org", ...state.orgs)
  push("topic", ...state.topics)
  push("type", state.type === "all" ? "" : state.type)
  if (state.type === "clip") push("lang", ...(state.langs ?? []))
  push("from", state.from)
  push("to", state.to)
  push("song", state.song)
  push("description", state.description)
  push(state.mode === "comments" ? "comments" : "search", state.text)
  return tokens
}

/** `base` with every filter replaced by the given ones; the sort stays. */
export function withTokens(
  base: SearchState,
  tokens: SearchToken[]
): SearchState {
  const all = (category: SearchCategory) =>
    tokens.filter((x) => x.category === category).map((x) => x.value)
  const one = (category: SearchCategory) => all(category)[0] ?? ""

  const comments = one("comments")
  const langs = all("lang")
  // An empty list is a choice too: clips in every language.
  const unset = base.langs?.length ? null : base.langs

  return {
    ...base,
    mode: comments ? "comments" : "videos",
    text: comments || one("search"),
    description: one("description"),
    channels: all("channel"),
    orgs: all("org"),
    topics: all("topic"),
    type: (one("type") || "all") as SearchType,
    langs: langs.length ? langs : unset,
    from: one("from"),
    to: one("to"),
    song: one("song") as SearchState["song"],
  }
}
