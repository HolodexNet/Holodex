import { withoutReplaced, type Token, type TokenRules } from "./search-input.ts"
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
  "comments",
] as const

export type SearchCategory = (typeof SEARCH_CATEGORIES)[number]

export type SearchToken = Token<SearchCategory>

const REPEATABLE = new Set<SearchCategory>(["channel", "org", "topic", "lang"])
/** Comment search can't be combined with any of these. */
const VIDEO_ONLY = new Set<SearchCategory>(["search", "from", "to", "song"])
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
  ["comment", "comments"],
  ["comments", "comments"],
]

function addToken(tokens: SearchToken[], token: SearchToken): SearchToken[] {
  const { category, value } = token
  let rest = withoutReplaced(tokens, token, REPEATABLE)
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
  return [...rest, token]
}

function removeToken(tokens: SearchToken[], token: SearchToken): SearchToken[] {
  return tokens.filter(
    (x) => x !== token && !(token.category === "type" && x.category === "lang")
  )
}

export const VIDEO_TOKENS: TokenRules<SearchCategory> = {
  categories: SEARCH_CATEGORIES,
  aliases: ALIASES,
  text: new Set(["search", "comments"]),
  add: addToken,
  remove: removeToken,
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
