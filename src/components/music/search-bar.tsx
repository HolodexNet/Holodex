import { useMemo } from "react"
import { useLocation } from "react-router"

import {
  MUSIC_ICONS,
  MUSIC_TYPE_LABELS,
  useMusicHints,
  useMusicNames,
  useMusicTokenLabel,
} from "@/components/music/search-categories"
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
import { intlLocale, useT } from "@/lib/i18n"
import { useMusicSuborgs } from "@/lib/musicdex/queries"
import {
  emptyMusicSearch,
  MUSIC_CATEGORIES,
  MUSIC_TOKENS,
  musicSearchHref,
  musicTokensOf,
  parseMusicSearch,
  withMusicTokens,
  type MusicCategory,
} from "@/lib/musicdex/search-query"
import { MUSIC_SEARCH_TYPES } from "@/lib/musicdex/types"
import { useOrgs } from "@/lib/queries"
import { useSettings } from "@/stores/settings"

/** Keeps song queries and filters separate from Holodex video search. */
export function MusicSearchBar(props: SearchBarProps) {
  const { t, lang } = useT()
  const { pathname, search } = useLocation()
  const preferEnglish = useSettings((s) => s.useEnglishName)

  const onSearchPage = pathname === "/music/search"
  const urlState = useMemo(
    () => (onSearchPage ? parseMusicSearch(new URLSearchParams(search)) : null),
    [onSearchPage, search]
  )
  const urlTokens = useMemo(
    () => urlState && musicTokensOf(urlState),
    [urlState]
  )

  const input = useTokenInput(MUSIC_TOKENS, useMusicNames(), urlTokens)
  const { category, value, tokens } = input
  const org = tokens.find((x) => x.category === "org")?.value ?? ""
  const hints = useMusicHints()
  const labelOf = useMusicTokenLabel(tokens)
  const autocomplete = useAutocomplete(input, false)
  const orgs = useOrgs()
  const suborgs = useMusicSuborgs(org, category === "suborg")

  const suggest = (of: MusicCategory): Suggestion<MusicCategory>[] => {
    switch (of) {
      case "channel":
        return suggestChannels(of, autocomplete.found?.vtuber, preferEnglish)
      case "org":
        return suggestOrgs(of, orgs.data, value, category ? 20 : 3)
      case "suborg":
        return (org ? (suborgs.data ?? []) : [])
          .filter((x) => matches(value, x))
          .slice(0, 20)
          .map((x) => option(of, x, x))
      case "type":
        return MUSIC_SEARCH_TYPES.filter((x) =>
          matches(value, x, t(MUSIC_TYPE_LABELS[x]))
        ).map((x) => option(of, x, t(MUSIC_TYPE_LABELS[x])))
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
      icons={MUSIC_ICONS}
      hints={hints}
      labelOf={labelOf}
      offered={
        org ? MUSIC_CATEGORIES : MUSIC_CATEGORIES.filter((x) => x !== "suborg")
      }
      // Songs share names with talents, so the words themselves come first.
      unprefixed={["search", "song", "artist", "channel", "org"]}
      defaultCategory="search"
      suggest={suggest}
      guide={
        category === "from" || category === "to"
          ? t("component.search.dateFormat")
          : undefined
      }
      loading={
        autocomplete.loading ||
        (category === "org" && orgs.isPending) ||
        (category === "suborg" && suborgs.isLoading)
      }
      href={(next) =>
        musicSearchHref(withMusicTokens(urlState ?? emptyMusicSearch(), next))
      }
      label={t("musicdex.sidebar.searchMusic")}
      placeholder={t("musicdex.search.placeholder")}
      submitLabel={t("musicdex.search.submitLabel")}
    />
  )
}
