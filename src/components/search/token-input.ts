import { useState } from "react"
import { useQuery } from "@tanstack/react-query"

import { useDebounced } from "@/hooks/use-debounced"
import { api } from "@/lib/api"
import { CHANNEL_URL_REGEX, VIDEO_URL_REGEX } from "@/lib/consts"
import { formatDay, suggestDates } from "@/lib/search-dates"
import {
  readInput,
  tokenKey,
  type Token,
  type TokenRules,
} from "@/lib/search-input"
import type { AutocompleteChannel, Org } from "@/lib/types"
import { channelName } from "@/lib/video"

export type Suggestion<C extends string> =
  | {
      kind: "token"
      token: Token<C>
      label: string
      hint?: string
      channel?: AutocompleteChannel
    }
  | { kind: "text"; token: Token<C> }
  | { kind: "category"; category: C }
  | { kind: "video"; id: string }

export function suggestionKey(suggestion: Suggestion<string>): string {
  switch (suggestion.kind) {
    case "video":
      return "video"
    case "category":
      return `category:${suggestion.category}`
    case "text":
      return `text:${suggestion.token.category}`
    default:
      return tokenKey(suggestion.token)
  }
}

/**
 * What is in a search bar: its chips and the text being typed.
 *
 * `urlTokens` are the filters of the search page that is open, `null` anywhere
 * else. The chips follow them, so they must only change with the URL.
 */
export function useTokenInput<C extends string>(
  rules: TokenRules<C>,
  names: Record<C, string>,
  urlTokens: Token<C>[] | null
) {
  const [text, setText] = useState("")
  const [tokens, setTokens] = useState<Token<C>[]>(urlTokens ?? [])
  const [synced, setSynced] = useState(urlTokens)
  if (urlTokens !== synced) {
    setSynced(urlTokens)
    if (urlTokens) setTokens(urlTokens)
  }

  const { category, value } = readInput(text, rules, names)
  return {
    rules,
    names,
    onSearchPage: urlTokens !== null,
    text,
    setText,
    tokens,
    setTokens,
    category,
    value,
    videoId: category ? undefined : VIDEO_URL_REGEX.exec(value)?.groups?.id,
    linkedChannel: CHANNEL_URL_REGEX.exec(value)?.groups?.id,
  }
}

export type TokenInput<C extends string> = ReturnType<typeof useTokenInput<C>>

/** Talents, and topics if asked for, that match the text being typed. */
export function useAutocomplete<C extends string>(
  { category, value, videoId, linkedChannel }: TokenInput<C>,
  withTopics: boolean
) {
  const debounced = useDebounced(value, 250)
  // A pasted channel link is looked up by its id.
  const lookup = linkedChannel ?? debounced
  const settled = lookup === (linkedChannel ?? value)
  const topics = withTopics && !category
  const enabled =
    !videoId && (!category || category === "channel") && lookup.length >= 2

  const query = useQuery({
    queryKey: topics
      ? ["autocomplete", lookup]
      : ["autocomplete", lookup, "vtuber"],
    queryFn: ({ signal }) =>
      topics
        ? api.autocomplete(lookup, signal)
        : api.autocompleteVtubers(lookup, signal),
    enabled,
    staleTime: 5 * 60_000,
  })
  return {
    found: enabled && settled ? query.data : undefined,
    loading: enabled && (!settled || query.isFetching),
  }
}

export function option<C extends string>(
  category: C,
  value: string,
  label: string,
  hint?: string | null
): Suggestion<C> {
  return {
    kind: "token",
    token: { category, value },
    label,
    hint: hint ?? undefined,
  }
}

export const matches = (
  typed: string,
  ...labels: (string | null | undefined)[]
) => labels.some((label) => label?.toLowerCase().includes(typed.toLowerCase()))

export const suggestText = <C extends string>(
  category: C,
  value: string
): Suggestion<C>[] =>
  value ? [{ kind: "text", token: { category, value } }] : []

export const suggestChannels = <C extends string>(
  category: C,
  channels: AutocompleteChannel[] | undefined,
  preferEnglish: boolean
): Suggestion<C>[] =>
  (channels ?? []).map((channel) => ({
    kind: "token",
    token: { category, value: channel.id },
    label: channelName(channel, preferEnglish),
    hint: channel.org ?? undefined,
    channel,
  }))

export const suggestOrgs = <C extends string>(
  category: C,
  orgs: Org[] | undefined,
  typed: string,
  limit: number
): Suggestion<C>[] =>
  (orgs ?? [])
    .filter((org) => matches(typed, org.name, org.name_jp))
    .slice(0, limit)
    .map((org) => option(category, org.name, org.name, org.name_jp))

export const suggestDays = <C extends string>(
  category: C,
  edge: "from" | "to",
  typed: string,
  locale: string
): Suggestion<C>[] =>
  suggestDates(typed, edge, locale).map(({ date, label }) =>
    label
      ? option(category, date, label, formatDay(date, locale))
      : option(category, date, formatDay(date, locale))
  )
