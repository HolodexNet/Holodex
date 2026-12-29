import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react"
import { useQuery } from "@tanstack/react-query"
import { useLocation, useNavigate } from "react-router"
import { cn } from "cn"

import { ChannelAvatar } from "@/components/common/channel-avatar"
import { LogoYoutubeIcon, MagnifyingGlassIcon, XIcon } from "@/components/icons"
import {
  CATEGORY_ICONS,
  SONG_LABELS,
  topicLabel,
  TYPE_LABELS,
  useSearchNames,
  useTokenLabel,
} from "@/components/search/search-categories"
import {
  SEARCH_BAR_FRAME_CLASS,
  SEARCH_BAR_INPUT_CLASS,
  SEARCH_BAR_SUBMIT_CLASS,
} from "@/components/search/search-bar-styles"
import { Kbd, KbdGroup } from "@/components/ui/kbd"
import { Spinner } from "@/components/ui/spinner"
import { useDebounced } from "@/hooks/use-debounced"
import { api } from "@/lib/api"
import { CHANNEL_URL_REGEX, TL_LANGS, VIDEO_URL_REGEX } from "@/lib/consts"
import { intlLocale, useT } from "@/lib/i18n"
import { rememberChannel, useOrgs, useTopics } from "@/lib/queries"
import { formatDay, suggestDates } from "@/lib/search-dates"
import { emptySearch, parseSearchParams, searchHref } from "@/lib/search-query"
import {
  addToken,
  isTextCategory,
  matchCategories,
  readInput,
  removeToken,
  SEARCH_CATEGORIES,
  tokenKey,
  tokensOf,
  withTokens,
  type SearchCategory,
  type SearchToken,
} from "@/lib/search-tokens"
import type { AutocompleteChannel } from "@/lib/types"
import { channelName } from "@/lib/video"
import { useSettings } from "@/stores/settings"

type Suggestion =
  | {
      kind: "token"
      token: SearchToken
      label: string
      hint?: string
      channel?: AutocompleteChannel
    }
  | { kind: "text"; token: SearchToken }
  | { kind: "category"; category: SearchCategory }
  | { kind: "video"; id: string }

const suggestionKey = (suggestion: Suggestion) => {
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

interface SearchBarProps {
  autoFocus?: boolean
  /** Called after a search or navigation is committed. */
  onCommit?: () => void
  className?: string
}

/**
 * Global search. Every filter is a chip: pick one from the suggestions, or
 * type its name first (`org: holo`, `from: last month`) to see only those.
 * Free text runs the search right away. A lone channel chip goes straight to
 * that channel, and a pasted YouTube link opens the video.
 */
export function SearchBar({ autoFocus, onCommit, className }: SearchBarProps) {
  const { t, lang } = useT()
  const locale = intlLocale(lang)
  const navigate = useNavigate()
  const location = useLocation()
  const preferEnglish = useSettings((s) => s.useEnglishName)
  const listId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const chipsRef = useRef<HTMLDivElement>(null)

  const onSearchPage = location.pathname === "/search"
  const urlState = useMemo(
    () =>
      onSearchPage
        ? parseSearchParams(new URLSearchParams(location.search))
        : null,
    [onSearchPage, location.search]
  )

  const [text, setText] = useState("")
  const [tokens, setTokens] = useState<SearchToken[]>(() =>
    urlState ? tokensOf(urlState) : []
  )
  const [open, setOpen] = useState(false)
  /** The row reached by keyboard or pointer; `null` leaves the default. */
  const [active, setActive] = useState<number | null>(null)

  // The URL is the source of truth on the search page: follow it.
  const [syncedState, setSyncedState] = useState(urlState)
  if (urlState !== syncedState) {
    setSyncedState(urlState)
    if (urlState) setTokens(tokensOf(urlState))
  }

  // "/" focuses search from anywhere outside a text field.
  useEffect(() => {
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key !== "/" || event.ctrlKey || event.metaKey || event.altKey)
        return
      const target = event.target as HTMLElement | null
      if (target?.closest("input, textarea, select, [contenteditable='true']"))
        return
      event.preventDefault()
      inputRef.current?.focus()
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [])

  // The chips scroll sideways, so keep the caret next to the newest one.
  useEffect(() => {
    if (document.activeElement !== inputRef.current) return
    chipsRef.current?.scrollTo({ left: chipsRef.current.scrollWidth })
  }, [tokens])

  const names = useSearchNames()
  const labelOf = useTokenLabel(tokens)
  const { category, value } = readInput(text, names)
  const videoId = category ? undefined : VIDEO_URL_REGEX.exec(value)?.groups?.id
  // A pasted channel link is looked up by its id.
  const linkedChannel = CHANNEL_URL_REGEX.exec(value)?.groups?.id
  const debounced = useDebounced(value, 250)
  const lookup = linkedChannel ?? debounced
  const settled = lookup === (linkedChannel ?? value)
  const canLookup =
    !videoId &&
    (category === null || category === "channel") &&
    lookup.length >= 2

  const autocomplete = useQuery({
    queryKey: category
      ? ["autocomplete", lookup, "vtuber"]
      : ["autocomplete", lookup],
    queryFn: ({ signal }) =>
      category
        ? api.autocompleteVtubers(lookup, signal)
        : api.autocomplete(lookup, signal),
    enabled: canLookup,
    staleTime: 5 * 60_000,
  })
  const orgs = useOrgs()
  const topics = useTopics(category === "topic")
  const found = canLookup && settled ? autocomplete.data : undefined

  const suggestionsFor = (of: SearchCategory): Suggestion[] => {
    const option = (
      id: string,
      label: string,
      hint?: string | null
    ): Suggestion => ({
      kind: "token",
      token: { category: of, value: id },
      label,
      hint: hint ?? undefined,
    })
    const needle = value.toLowerCase()
    const matches = (...labels: (string | null | undefined)[]) =>
      labels.some((label) => label?.toLowerCase().includes(needle))

    switch (of) {
      case "channel":
        return (found?.vtuber ?? []).map((channel) => ({
          ...option(channel.id, channelName(channel, preferEnglish)),
          hint: channel.org ?? undefined,
          channel,
        }))
      case "org":
        return (orgs.data ?? [])
          .filter((org) => matches(org.name, org.name_jp))
          .slice(0, category ? 20 : 3)
          .map((org) => option(org.name, org.name, org.name_jp))
      case "topic":
        return (
          category
            ? (topics.data ?? [])
                .filter((topic) => matches(topic.id, topicLabel(topic.id)))
                .slice(0, 20)
            : (found?.topic ?? [])
        ).map((topic) => option(topic.id, topicLabel(topic.id)))
      case "type":
        return (["stream", "clip", "placeholder"] as const)
          .filter((type) => matches(type, t(TYPE_LABELS[type])))
          .map((type) => option(type, t(TYPE_LABELS[type])))
      case "song":
        return (["none", "one", "many"] as const)
          .filter((song) => matches(song, t(SONG_LABELS[song])))
          .map((song) => option(song, t(SONG_LABELS[song])))
      case "lang":
        return TL_LANGS.filter((x) => matches(x.value, x.text)).map((x) =>
          option(x.value, x.text)
        )
      case "from":
      case "to":
        return suggestDates(value, of, locale).map(({ date, label }) =>
          label
            ? option(date, label, formatDay(date, locale))
            : option(date, formatDay(date, locale))
        )
      default:
        return value ? [{ kind: "text", token: { category: of, value } }] : []
    }
  }

  const browsing = !category && !value
  const toCategory = (of: SearchCategory): Suggestion => ({
    kind: "category",
    category: of,
  })
  const candidates: Suggestion[] = videoId
    ? [{ kind: "video", id: videoId }]
    : category
      ? suggestionsFor(category)
      : browsing
        ? SEARCH_CATEGORIES.map(toCategory)
        : linkedChannel
          ? suggestionsFor("channel")
          : [
              ...suggestionsFor("channel"),
              ...suggestionsFor("topic"),
              ...suggestionsFor("org"),
              ...suggestionsFor("search"),
              ...suggestionsFor("comments"),
              ...matchCategories(value, names).map(toCategory),
            ]
  const taken = new Set(tokens.map(tokenKey))
  const suggestions = candidates.filter(
    (x) => x.kind !== "token" || !taken.has(tokenKey(x.token))
  )

  // With filters picked and nothing typed, Enter searches.
  const resting = browsing && tokens.length > 0 ? -1 : 0
  const activeIndex = Math.min(active ?? resting, suggestions.length - 1)
  const activeSuggestion = suggestions[activeIndex]
  const enterSearches = !activeSuggestion || activeSuggestion.kind === "text"
  const canSearch = value
    ? !category ||
      isTextCategory(category) ||
      activeSuggestion?.kind === "token"
    : tokens.length > 0

  let status: string | null = null
  if (!suggestions.length) {
    const loading =
      (canLookup && (!settled || autocomplete.isFetching)) ||
      (category === "topic" && topics.isPending) ||
      (category === "org" && orgs.isPending)
    const tooShort = category === "channel" ? value.length < 2 : !value
    status = loading
      ? t("component.search.searching")
      : tooShort
        ? t("component.search.typeToSearch")
        : t("component.search.noMatch")
  }

  const finish = () => {
    setText("")
    setActive(null)
    setOpen(false)
    inputRef.current?.blur()
    onCommit?.()
  }

  const hrefFor = (next: SearchToken[]) =>
    searchHref(withTokens(urlState ?? emptySearch(), next))

  const run = (next: SearchToken[]) => {
    if (!next.length && !urlState) return
    setTokens(next)
    navigate(
      next.length === 1 && next[0].category === "channel"
        ? `/channel/${next[0].value}`
        : hrefFor(next)
    )
    finish()
  }

  const edit = (next: string) => {
    setText(next)
    setActive(null)
    setOpen(true)
    inputRef.current?.focus()
  }

  const choose = (suggestion: Suggestion) => {
    switch (suggestion.kind) {
      case "video":
        navigate(`/watch/${suggestion.id}`)
        finish()
        break
      case "text":
        run(addToken(tokens, suggestion.token))
        break
      case "category":
        edit(`${names[suggestion.category]}: `)
        break
      case "token":
        if (suggestion.channel) rememberChannel(suggestion.channel)
        setTokens(addToken(tokens, suggestion.token))
        edit("")
    }
  }

  /** Searches with the chips and whatever is still being typed. */
  const submit = () => {
    if (!value) return run(tokens)
    if (videoId) return choose({ kind: "video", id: videoId })
    if (!linkedChannel && (!category || isTextCategory(category)))
      return run(addToken(tokens, { category: category ?? "search", value }))
    if (activeSuggestion?.kind === "token") {
      if (activeSuggestion.channel) rememberChannel(activeSuggestion.channel)
      run(addToken(tokens, activeSuggestion.token))
    }
  }

  const remove = (token: SearchToken) => {
    const next = removeToken(tokens, token)
    setTokens(next)
    if (urlState) navigate(hrefFor(next), { replace: true })
  }

  /** Puts typed words back into the field. */
  const reopen = (token: SearchToken) => {
    setTokens(removeToken(tokens, token))
    edit(
      token.category === "search"
        ? token.value
        : `${names[token.category]}: ${token.value}`
    )
  }

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing) return
    switch (event.key) {
      case "ArrowDown":
      case "ArrowUp": {
        if (!suggestions.length) return
        event.preventDefault()
        setOpen(true)
        const step = event.key === "ArrowDown" ? 1 : -1
        const from = Math.max(activeIndex, step > 0 ? -1 : 0)
        const next = (from + step + suggestions.length) % suggestions.length
        setActive(next)
        document
          .getElementById(`${listId}-${next}`)
          ?.scrollIntoView({ block: "nearest" })
        break
      }
      case "Enter":
        event.preventDefault()
        if (open && activeSuggestion && !event.shiftKey)
          choose(activeSuggestion)
        else submit()
        break
      case "Escape":
        if (open) {
          event.preventDefault()
          setOpen(false)
        } else {
          inputRef.current?.blur()
        }
        break
      case "Backspace": {
        const last = tokens.at(-1)
        if (text || !last) break
        event.preventDefault()
        if (isTextCategory(last.category)) reopen(last)
        else setTokens(removeToken(tokens, last))
      }
    }
  }

  const renderSuggestion = (suggestion: Suggestion) => {
    if (suggestion.kind === "category") {
      const Icon = CATEGORY_ICONS[suggestion.category]
      return (
        <>
          <Icon />
          <span className="truncate font-medium sm:w-28 sm:shrink-0">
            {names[suggestion.category]}
          </span>
          <span className="min-w-0 flex-1 truncate text-muted-foreground max-sm:hidden">
            {t(`component.search.hints.${suggestion.category}`)}
          </span>
        </>
      )
    }

    const isVideo = suggestion.kind === "video"
    const Icon = isVideo
      ? LogoYoutubeIcon
      : CATEGORY_ICONS[suggestion.token.category]
    const isToken = suggestion.kind === "token"
    return (
      <>
        {isToken && suggestion.channel ? (
          <ChannelAvatar
            channel={suggestion.channel}
            size={20}
            className="-mx-0.5"
          />
        ) : (
          <Icon />
        )}
        <span className="min-w-0 flex-1 truncate">
          {isVideo
            ? suggestion.id
            : isToken
              ? suggestion.label
              : suggestion.token.value}
          {isToken && suggestion.hint && (
            <span className="ml-2 text-xs text-muted-foreground">
              {suggestion.hint}
            </span>
          )}
        </span>
        {!category && (
          <span className="shrink-0 text-xs text-muted-foreground">
            {isVideo
              ? t("component.search.type.videourl")
              : names[suggestion.token.category]}
          </span>
        )}
      </>
    )
  }

  return (
    <div
      className={cn("relative w-full min-w-0", className)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false)
      }}
    >
      <div
        className={cn(SEARCH_BAR_FRAME_CLASS, "flex-nowrap")}
        onClick={() => inputRef.current?.focus()}
      >
        <div
          ref={chipsRef}
          className="no-scrollbar flex min-w-0 flex-1 items-center gap-1 overflow-x-auto"
        >
          {tokens.map((token) => {
            const Icon = CATEGORY_ICONS[token.category]
            const label = labelOf(token)
            return (
              <span
                key={tokenKey(token)}
                title={`${names[token.category]}: ${label}`}
                className="flex h-6 max-w-48 shrink-0 items-center gap-1 rounded-lg bg-secondary pr-0.5 pl-1.5 text-xs text-secondary-foreground [&>svg]:size-3.5 [&>svg]:shrink-0 [&>svg]:text-muted-foreground"
              >
                <Icon aria-hidden />
                {isTextCategory(token.category) ? (
                  <button
                    type="button"
                    className="cursor-text truncate rounded-sm focus-ring-sm"
                    onClick={(event) => {
                      event.stopPropagation()
                      reopen(token)
                    }}
                  >
                    {label}
                  </button>
                ) : (
                  <span className="truncate">{label}</span>
                )}
                <button
                  type="button"
                  aria-label={t("component.search.removeFilter", [label])}
                  className="rounded-md p-1 text-muted-foreground focus-ring-sm hover:bg-foreground/10 hover:text-foreground"
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={(event) => {
                    event.stopPropagation()
                    remove(token)
                  }}
                >
                  <XIcon className="size-3" />
                </button>
              </span>
            )
          })}
          <input
            ref={inputRef}
            value={text}
            onChange={(event) => {
              setText(event.target.value)
              setOpen(true)
              setActive(null)
            }}
            onFocus={() => setOpen(true)}
            onClick={() => setOpen(true)}
            onKeyDown={onKeyDown}
            autoFocus={autoFocus}
            type="text"
            inputMode="search"
            enterKeyHint="search"
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            placeholder={tokens.length ? "" : t("component.search.placeholder")}
            aria-label={t("component.search.searchLabel")}
            role="combobox"
            aria-expanded={open && suggestions.length > 0}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={
              open && activeSuggestion ? `${listId}-${activeIndex}` : undefined
            }
            className={SEARCH_BAR_INPUT_CLASS}
          />
        </div>
        {autocomplete.isFetching && (
          <Spinner className="shrink-0 text-muted-foreground" />
        )}
        {(text || tokens.length > 0) && (
          <button
            type="button"
            aria-label={t("component.search.clearAll")}
            title={t("component.search.clearAll")}
            className={SEARCH_BAR_SUBMIT_CLASS}
            onClick={(event) => {
              event.stopPropagation()
              setTokens([])
              edit("")
            }}
          >
            <XIcon className="size-4" />
          </button>
        )}
        <button
          type="button"
          aria-label={t("component.search.searchLabel")}
          className={SEARCH_BAR_SUBMIT_CLASS}
          onClick={(event) => {
            event.stopPropagation()
            submit()
          }}
        >
          <MagnifyingGlassIcon className="size-4" />
        </button>
      </div>

      {open && (
        <div
          className="absolute inset-x-0 top-full z-50 mt-1.5 overflow-hidden rounded-2xl surface-floating shadow-2xl"
          // Keep focus in the input so the list does not close first.
          onMouseDown={(event) => event.preventDefault()}
        >
          {browsing && (
            <p className="px-4 pt-3 pb-1 text-xs text-muted-foreground">
              {t("component.search.options")}
            </p>
          )}
          {status && (
            <p
              className="px-4 py-3 text-sm text-muted-foreground"
              aria-live="polite"
            >
              {status}
            </p>
          )}
          <ul
            id={listId}
            role="listbox"
            aria-label={t("component.search.options")}
            hidden={!suggestions.length}
            className="max-h-[min(27rem,60svh)] overflow-y-auto overscroll-contain p-1"
            onMouseLeave={() => setActive(null)}
          >
            {suggestions.map((suggestion, index) => (
              <li
                key={suggestionKey(suggestion)}
                id={`${listId}-${index}`}
                role="option"
                aria-selected={index === activeIndex}
                className={cn(
                  "flex h-9 cursor-pointer items-center gap-2.5 rounded-xl px-3 text-sm [&>svg]:size-4 [&>svg]:shrink-0 [&>svg]:text-muted-foreground",
                  index === activeIndex && "bg-accent"
                )}
                onMouseMove={() => setActive(index)}
                onClick={() => choose(suggestion)}
              >
                {renderSuggestion(suggestion)}
              </li>
            ))}
          </ul>
          {(activeSuggestion || canSearch) && (
            <div className="flex items-center gap-4 border-t px-4 py-2 text-xs text-muted-foreground max-md:hidden">
              <span className="flex items-center gap-1.5">
                <Kbd>Enter</Kbd>
                {enterSearches
                  ? t("component.search.searchLabel")
                  : t("component.search.choose")}
              </span>
              {!enterSearches && canSearch && (
                <span className="flex items-center gap-1.5">
                  <KbdGroup>
                    <Kbd>Shift</Kbd>
                    <Kbd>Enter</Kbd>
                  </KbdGroup>
                  {t("component.search.searchLabel")}
                </span>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
