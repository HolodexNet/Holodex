import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react"
import { useNavigate } from "react-router"
import { cn } from "cn"

import { ChannelAvatar } from "@/components/common/channel-avatar"
import { LogoYoutubeIcon, MagnifyingGlassIcon, XIcon } from "@/components/icons"
import {
  SEARCH_BAR_FRAME_CLASS,
  SEARCH_BAR_INPUT_CLASS,
  SEARCH_BAR_SUBMIT_CLASS,
} from "@/components/search/search-bar-styles"
import type { IconType } from "@/components/search/search-categories"
import {
  suggestionKey,
  type Suggestion,
  type TokenInput,
} from "@/components/search/token-input"
import { Kbd, KbdGroup } from "@/components/ui/kbd"
import { Spinner } from "@/components/ui/spinner"
import { useT } from "@/lib/i18n"
import { rememberChannel } from "@/lib/queries"
import { matchCategories, tokenKey, type Token } from "@/lib/search-input"

export interface SearchBarProps {
  autoFocus?: boolean
  /** Called after a search or navigation is committed. */
  onCommit?: () => void
  className?: string
}

interface TokenSearchBarProps<C extends string> extends SearchBarProps {
  input: TokenInput<C>
  icons: Record<C, IconType>
  /** One line on what each filter does. */
  hints: Record<C, string>
  labelOf: (token: Token<C>) => string
  /** Filters that can be picked right now; all of them by default. */
  offered?: readonly C[]
  /** What unprefixed text is looked up in, best guess first. */
  unprefixed: readonly C[]
  /** The category unprefixed text is searched as. */
  defaultCategory: C
  suggest: (category: C) => Suggestion<C>[]
  /** How to type a value for the filter being entered. */
  guide?: string
  loading: boolean
  /** The search page showing these filters. */
  href: (tokens: Token<C>[]) => string
  /** A better place to go than the search page, if there is one. */
  landing?: (tokens: Token<C>[]) => string | undefined
  label: string
  placeholder: string
  submitLabel: string
}

/**
 * A search field where every filter is a chip: pick one from the suggestions,
 * or type its name first (`org: holo`, `from: last month`) to see only those.
 * Free text runs the search right away.
 */
export function TokenSearchBar<C extends string>({
  input,
  icons,
  hints,
  labelOf,
  offered = input.rules.categories,
  unprefixed,
  defaultCategory,
  suggest,
  guide,
  loading,
  href,
  landing,
  label,
  placeholder,
  submitLabel,
  autoFocus,
  onCommit,
  className,
}: TokenSearchBarProps<C>) {
  const { t } = useT()
  const navigate = useNavigate()
  const listId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const chipsRef = useRef<HTMLDivElement>(null)
  const {
    rules,
    names,
    text,
    setText,
    tokens,
    setTokens,
    category,
    value,
    videoId,
    linkedChannel,
  } = input
  const [open, setOpen] = useState(false)
  /** The row reached by keyboard or pointer; `null` leaves the default. */
  const [active, setActive] = useState<number | null>(null)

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

  const browsing = !category && !value
  const toCategory = (of: C): Suggestion<C> => ({
    kind: "category",
    category: of,
  })
  const candidates: Suggestion<C>[] = videoId
    ? [{ kind: "video", id: videoId }]
    : category
      ? suggest(category)
      : browsing
        ? offered.map(toCategory)
        : linkedChannel
          ? suggest("channel" as C)
          : [
              ...unprefixed.flatMap(suggest),
              ...matchCategories(value, rules, names)
                .filter((x) => offered.includes(x))
                .map(toCategory),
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
      rules.text.has(category) ||
      activeSuggestion?.kind === "token"
    : tokens.length > 0

  let status: string | null = null
  if (!suggestions.length) {
    const tooShort =
      category === "channel"
        ? value.length < 2
        : !!category && rules.text.has(category) && !value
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

  const run = (next: Token<C>[]) => {
    if (!next.length && !input.onSearchPage) return
    setTokens(next)
    navigate(landing?.(next) ?? href(next))
    finish()
  }

  const edit = (next: string) => {
    setText(next)
    setActive(null)
    setOpen(true)
    inputRef.current?.focus()
  }

  const choose = (suggestion: Suggestion<C>) => {
    switch (suggestion.kind) {
      case "video":
        navigate(`/watch/${suggestion.id}`)
        finish()
        break
      case "text":
        run(rules.add(tokens, suggestion.token))
        break
      case "category":
        edit(`${names[suggestion.category]}: `)
        break
      case "token":
        if (suggestion.channel) rememberChannel(suggestion.channel)
        setTokens(rules.add(tokens, suggestion.token))
        edit("")
    }
  }

  /** Searches with the chips and whatever is still being typed. */
  const submit = () => {
    if (!value) return run(tokens)
    if (videoId) return choose({ kind: "video", id: videoId })
    if (!linkedChannel && (!category || rules.text.has(category)))
      return run(
        rules.add(tokens, { category: category ?? defaultCategory, value })
      )
    if (activeSuggestion?.kind === "token") {
      if (activeSuggestion.channel) rememberChannel(activeSuggestion.channel)
      run(rules.add(tokens, activeSuggestion.token))
    }
  }

  const remove = (token: Token<C>) => {
    const next = rules.remove(tokens, token)
    setTokens(next)
    if (input.onSearchPage) navigate(href(next), { replace: true })
  }

  /** Puts typed words back into the field. */
  const reopen = (token: Token<C>) => {
    setTokens(rules.remove(tokens, token))
    edit(
      token.category === defaultCategory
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
        if (rules.text.has(last.category)) reopen(last)
        else setTokens(rules.remove(tokens, last))
      }
    }
  }

  const renderSuggestion = (suggestion: Suggestion<C>) => {
    if (suggestion.kind === "category") {
      const Icon: IconType = icons[suggestion.category]
      return (
        <>
          <Icon />
          <span className="truncate font-medium sm:w-36 sm:shrink-0">
            {names[suggestion.category]}
          </span>
          <span className="min-w-0 flex-1 truncate text-muted-foreground max-sm:hidden">
            {hints[suggestion.category]}
          </span>
        </>
      )
    }

    const isVideo = suggestion.kind === "video"
    const Icon: IconType = isVideo
      ? LogoYoutubeIcon
      : icons[suggestion.token.category]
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
            const Icon: IconType = icons[token.category]
            const label = labelOf(token)
            return (
              <span
                key={tokenKey(token)}
                title={`${names[token.category]}: ${label}`}
                className="flex h-6 max-w-48 shrink-0 items-center gap-1 rounded-lg bg-secondary pr-0.5 pl-1.5 text-xs text-secondary-foreground [&>svg]:size-3.5 [&>svg]:shrink-0 [&>svg]:text-muted-foreground"
              >
                <Icon aria-hidden />
                {rules.text.has(token.category) ? (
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
            placeholder={tokens.length ? "" : placeholder}
            aria-label={label}
            role="combobox"
            aria-expanded={open && suggestions.length > 0}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-describedby={open && guide ? `${listId}-guide` : undefined}
            aria-activedescendant={
              open && activeSuggestion ? `${listId}-${activeIndex}` : undefined
            }
            className={SEARCH_BAR_INPUT_CLASS}
          />
        </div>
        {loading && <Spinner className="shrink-0 text-muted-foreground" />}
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
          aria-label={submitLabel}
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
          {(browsing || guide) && (
            <p
              id={`${listId}-guide`}
              className="px-4 pt-3 pb-1 text-xs text-muted-foreground"
            >
              {guide ?? t("component.search.options")}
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
