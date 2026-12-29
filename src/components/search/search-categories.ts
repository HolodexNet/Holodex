import type { ComponentType, SVGProps } from "react"

import {
  ArticleIcon,
  BuildingsIcon,
  CalendarBlankIcon,
  ChatTextIcon,
  FilmStripIcon,
  HashIcon,
  MusicNotesIcon,
  TextTIcon,
  TranslateIcon,
  UserIcon,
} from "@/components/icons"
import { TL_LANGS } from "@/lib/consts"
import { intlLocale, useT } from "@/lib/i18n"
import { useChannelInfos } from "@/lib/queries"
import { formatDay } from "@/lib/search-dates"
import type { SearchState, SearchType } from "@/lib/search-query"
import type {
  SearchCategory,
  SearchNames,
  SearchToken,
} from "@/lib/search-tokens"
import { channelName } from "@/lib/video"
import { useSettings } from "@/stores/settings"

export type IconType = ComponentType<SVGProps<SVGSVGElement>>

export const CATEGORY_ICONS: Record<SearchCategory, IconType> = {
  search: TextTIcon,
  channel: UserIcon,
  org: BuildingsIcon,
  topic: HashIcon,
  type: FilmStripIcon,
  from: CalendarBlankIcon,
  to: CalendarBlankIcon,
  song: MusicNotesIcon,
  lang: TranslateIcon,
  description: ArticleIcon,
  comments: ChatTextIcon,
}

export const TYPE_LABELS: Record<SearchType, string> = {
  all: "views.search.type.all",
  stream: "views.search.type.official",
  clip: "views.search.type.clip",
  placeholder: "views.search.type.placeholder",
}

export const SONG_LABELS: Record<SearchState["song"], string> = {
  "": "views.search.songsAny",
  none: "views.search.songsNone",
  one: "views.search.songsOne",
  many: "views.search.songsMany",
}

export const topicLabel = (id: string) => id.replace(/_/g, " ")

export const langLabel = (value: string) =>
  TL_LANGS.find((lang) => lang.value === value)?.text ?? value

/** Several of the reused translations start in lower case. */
const sentenceCase = (text: string) =>
  text.charAt(0).toLocaleUpperCase() + text.slice(1)

export function useSearchNames(): SearchNames {
  const { t } = useT()
  return {
    search: t("component.search.searchLabel"),
    channel: sentenceCase(t("component.search.type.channel")),
    org: t("views.channels.sortOptions.org"),
    topic: sentenceCase(t("component.search.type.topic")),
    type: t("views.search.typeDropdownLabel"),
    from: t("views.search.dateFrom"),
    to: t("views.search.dateTo"),
    song: t("views.search.songs"),
    lang: t("views.settings.languageSettings"),
    description: sentenceCase(t("component.search.type.description")),
    comments: sentenceCase(t("component.search.type.comments")),
  }
}

/** Display text for the value of a filter. */
export function useTokenLabel(tokens: SearchToken[]) {
  const { t, lang } = useT()
  const names = useSearchNames()
  const preferEnglish = useSettings((s) => s.useEnglishName)
  const channels = useChannelInfos(
    tokens.filter((x) => x.category === "channel").map((x) => x.value)
  )

  return ({ category, value }: SearchToken): string => {
    switch (category) {
      case "channel": {
        const info = channels.get(value)
        return info ? channelName(info, preferEnglish) : value
      }
      case "topic":
        return topicLabel(value)
      case "type":
        return t(TYPE_LABELS[value as SearchType])
      case "song":
        return t(SONG_LABELS[value as SearchState["song"]])
      case "lang":
        return langLabel(value)
      case "from":
      case "to":
        return `${names[category]} ${formatDay(value, intlLocale(lang))}`
      default:
        return value
    }
  }
}
