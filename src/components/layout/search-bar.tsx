import { useMemo } from "react"
import { useLocation } from "react-router"

import {
  CATEGORY_ICONS,
  SONG_LABELS,
  topicLabel,
  TYPE_LABELS,
  useSearchHints,
  useSearchNames,
  useTokenLabel,
} from "@/components/search/search-categories"
import {
  matches,
  option,
  suggestChannels,
  suggestDays,
  suggestOrgs,
  suggestText,
  useAutocomplete,
  useTokenInput,
  type Suggestion,
} from "@/components/search/token-input"
import {
  TokenSearchBar,
  type SearchBarProps,
} from "@/components/search/token-search-bar"
import { TL_LANGS } from "@/lib/consts"
import { intlLocale, useT } from "@/lib/i18n"
import { useOrgs, useTopics } from "@/lib/queries"
import { emptySearch, parseSearchParams, searchHref } from "@/lib/search-query"
import {
  tokensOf,
  VIDEO_TOKENS,
  withTokens,
  type SearchCategory,
} from "@/lib/search-tokens"
import { useSettings } from "@/stores/settings"

/**
 * Global search. A lone channel chip goes straight to that channel, and a
 * pasted YouTube link opens the video.
 */
export function SearchBar(props: SearchBarProps) {
  const { t, lang } = useT()
  const { pathname, search } = useLocation()
  const preferEnglish = useSettings((s) => s.useEnglishName)

  const onSearchPage = pathname === "/search"
  const urlState = useMemo(
    () =>
      onSearchPage ? parseSearchParams(new URLSearchParams(search)) : null,
    [onSearchPage, search]
  )
  const urlTokens = useMemo(() => urlState && tokensOf(urlState), [urlState])

  const input = useTokenInput(VIDEO_TOKENS, useSearchNames(), urlTokens)
  const { category, value } = input
  const hints = useSearchHints()
  const labelOf = useTokenLabel(input.tokens)
  const autocomplete = useAutocomplete(input, true)
  const orgs = useOrgs()
  const topics = useTopics(category === "topic")

  const suggest = (of: SearchCategory): Suggestion<SearchCategory>[] => {
    switch (of) {
      case "channel":
        return suggestChannels(of, autocomplete.found?.vtuber, preferEnglish)
      case "org":
        return suggestOrgs(of, orgs.data, value, category ? 20 : 3)
      case "topic":
        return (
          category
            ? (topics.data ?? [])
                .filter((x) => matches(value, x.id, topicLabel(x.id)))
                .slice(0, 20)
            : (autocomplete.found?.topic ?? [])
        ).map((x) => option(of, x.id, topicLabel(x.id)))
      case "type":
        return (["stream", "clip", "placeholder"] as const)
          .filter((x) => matches(value, x, t(TYPE_LABELS[x])))
          .map((x) => option(of, x, t(TYPE_LABELS[x])))
      case "song":
        return (["none", "one", "many"] as const)
          .filter((x) => matches(value, x, t(SONG_LABELS[x])))
          .map((x) => option(of, x, t(SONG_LABELS[x])))
      case "lang":
        return TL_LANGS.filter((x) => matches(value, x.value, x.text)).map(
          (x) => option(of, x.value, x.text)
        )
      case "from":
      case "to":
        return suggestDays(of, of, value, intlLocale(lang))
      default:
        return suggestText(of, value)
    }
  }

  return (
    <TokenSearchBar
      {...props}
      input={input}
      icons={CATEGORY_ICONS}
      hints={hints}
      labelOf={labelOf}
      unprefixed={["channel", "topic", "org", "search", "comments"]}
      defaultCategory="search"
      suggest={suggest}
      guide={
        category === "from" || category === "to"
          ? t("component.search.dateFormat")
          : undefined
      }
      loading={
        autocomplete.loading ||
        (category === "topic" && topics.isPending) ||
        (category === "org" && orgs.isPending)
      }
      href={(tokens) =>
        searchHref(withTokens(urlState ?? emptySearch(), tokens))
      }
      landing={(tokens) =>
        tokens.length === 1 && tokens[0].category === "channel"
          ? `/channel/${tokens[0].value}`
          : undefined
      }
      label={t("component.search.searchLabel")}
      placeholder={t("component.search.placeholder")}
      submitLabel={t("component.search.searchLabel")}
    />
  )
}
