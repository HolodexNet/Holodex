import {
  BuildingsIcon,
  CalendarBlankIcon,
  FilmStripIcon,
  MicrophoneStageIcon,
  MusicNoteIcon,
  TextTIcon,
  UserIcon,
  UsersThreeIcon,
} from "@/components/icons"
import {
  topicLabel,
  useChannelNames,
  useSearchNames,
  type IconType,
} from "@/components/search/search-categories"
import { intlLocale, useT } from "@/lib/i18n"
import type { MusicCategory, MusicToken } from "@/lib/musicdex/search-query"
import type { MusicSearchType } from "@/lib/musicdex/types"
import { formatDay } from "@/lib/search-dates"

export const MUSIC_ICONS: Record<MusicCategory, IconType> = {
  search: TextTIcon,
  song: MusicNoteIcon,
  artist: MicrophoneStageIcon,
  channel: UserIcon,
  org: BuildingsIcon,
  suborg: UsersThreeIcon,
  type: FilmStripIcon,
  from: CalendarBlankIcon,
  to: CalendarBlankIcon,
}

export const MUSIC_TYPE_LABELS: Record<MusicSearchType, string> = {
  mv: "musicdex.songList.musicVideo",
  stream: "musicdex.search.typeStream",
}

/** Organizations in the music index use underscores for spaces. */
export const musicOrgLabel = topicLabel

export function useMusicNames(): Record<MusicCategory, string> {
  const { t } = useT()
  const { search, channel, org, type, from, to } = useSearchNames()
  return {
    search,
    song: t("musicdex.search.songName"),
    artist: t("musicdex.search.originalArtist"),
    channel,
    org,
    suborg: t("musicdex.search.subOrganizations"),
    type,
    from,
    to,
  }
}

export function useMusicHints(): Record<MusicCategory, string> {
  const { t } = useT()
  return {
    search: t("musicdex.search.queryPlaceholder"),
    song: t("musicdex.search.songPlaceholder"),
    artist: t("musicdex.search.artistPlaceholder"),
    channel: t("musicdex.search.hints.channel"),
    org: t("musicdex.search.hints.org"),
    suborg: t("musicdex.search.hints.suborg"),
    type: t("musicdex.search.hints.type"),
    from: t("component.search.hints.from"),
    to: t("component.search.hints.to"),
  }
}

export function useMusicTokenLabel(tokens: MusicToken[]) {
  const { t, lang } = useT()
  const names = useMusicNames()
  const nameOf = useChannelNames(
    tokens.filter((x) => x.category === "channel").map((x) => x.value)
  )

  return ({ category, value }: MusicToken): string => {
    switch (category) {
      case "channel":
        return nameOf(value)
      case "org":
        return musicOrgLabel(value)
      case "type":
        return t(MUSIC_TYPE_LABELS[value as MusicSearchType])
      case "from":
      case "to":
        return `${names[category]} ${formatDay(value, intlLocale(lang))}`
      default:
        return value
    }
  }
}
