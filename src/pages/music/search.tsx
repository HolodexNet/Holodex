import { useState } from "react"
import { useSearchParams } from "react-router"

import { SimpleSelect } from "@/components/common/simple-select"
import { ErrorMessage, StateMessage } from "@/components/common/state-message"
import { OrgIcon } from "@/components/layout/org-selector"
import {
  MUSIC_ICONS,
  MUSIC_TYPE_LABELS,
  musicOrgLabel,
  useMusicHints,
  useMusicNames,
} from "@/components/music/search-categories"
import { SongList } from "@/components/music/song-list"
import {
  ChannelPill,
  DatePill,
  FilterRow,
  ListPill,
  SearchField,
  TextPill,
} from "@/components/search/filter-pills"
import { matches } from "@/components/search/token-input"
import { Button } from "@/components/ui/button"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { useDocumentTitle } from "@/hooks/use-document-title"
import { intlLocale, useT } from "@/lib/i18n"
import { useMusicSearch } from "@/lib/musicdex/queries"
import {
  hasMusicFilters,
  NO_MUSIC_FILTERS,
  parseMusicSearch,
  toMusicSearchParams,
  type MusicSearchState,
} from "@/lib/musicdex/search-query"
import {
  MUSIC_SEARCH_SORTS,
  MUSIC_SEARCH_TYPES,
  type MusicSearchResult,
  type MusicSearchSort,
} from "@/lib/musicdex/types"
import { useOrgs } from "@/lib/queries"
import { useSettings } from "@/stores/settings"

const SORT_KEY = "musicdex-sort"

function storedSort() {
  try {
    const stored = localStorage.getItem(SORT_KEY)
    return MUSIC_SEARCH_SORTS.find((sort) => sort === stored)
  } catch {
    return undefined
  }
}

interface FilterProps {
  state: MusicSearchState
  update: (patch: Partial<MusicSearchState>) => void
}

function OrgPill({
  state,
  update,
  orgs,
}: FilterProps & { orgs: MusicSearchResult["orgs"] }) {
  const { t, lang } = useT()
  const names = useMusicNames()
  const directory = useOrgs()
  const [query, setQuery] = useState("")

  const toOption = (name: string) => {
    const org = directory.data?.find((x) => x.name === name) ?? { name }
    const count = orgs?.find((x) => x.name === name)?.count
    return {
      value: name,
      label: musicOrgLabel(name),
      hint: count?.toLocaleString(intlLocale(lang)),
      icon: <OrgIcon org={org} className="size-6" />,
      name_jp: org.name_jp,
    }
  }

  return (
    <ListPill
      single
      icon={MUSIC_ICONS.org}
      label={names.org}
      empty={t(
        orgs ? "component.search.noMatch" : "component.search.searching"
      )}
      selected={state.org ? [toOption(state.org)] : []}
      options={(orgs ?? [])
        .map((org) => toOption(org.name))
        .filter((x) => matches(query.trim(), x.label, x.name_jp))}
      query={query}
      onQueryChange={setQuery}
      onChange={([org = ""]) => update({ org, suborgs: [] })}
    />
  )
}

function SuborgPill({
  state,
  update,
  suborgs,
}: FilterProps & { suborgs: string[] | undefined }) {
  const { t } = useT()
  const names = useMusicNames()
  const [query, setQuery] = useState("")
  const toOption = (value: string) => ({ value, label: value })

  return (
    <ListPill
      icon={MUSIC_ICONS.suborg}
      label={names.suborg}
      note={t("musicdex.search.matchAny")}
      empty={t(
        suborgs ? "component.search.noMatch" : "component.search.searching"
      )}
      selected={state.suborgs.map(toOption)}
      options={(suborgs ?? [])
        .filter((x) => matches(query.trim(), x))
        .map(toOption)}
      query={query}
      onQueryChange={setQuery}
      onChange={(next) => update({ suborgs: next })}
    />
  )
}

export default function MusicSearch() {
  const { t, tc, lang } = useT()
  useDocumentTitle(t("musicdex.search.documentTitle"))
  const names = useMusicNames()
  const hints = useMusicHints()
  const [params, setParams] = useSearchParams()
  const state = parseMusicSearch(params)
  const blocked = useSettings((s) => s.blockedChannels)
  const sort = state.sort || (storedSort() ?? "relevance")
  const page = Math.min(
    209,
    Math.max(1, Number.parseInt(params.get("page") || "1", 10) || 1)
  )
  const result = useMusicSearch({
    q: state.q || "*",
    song: state.song,
    artist: state.artist,
    channelId: state.channels.join("\n"),
    org: state.org,
    suborg: state.suborgs.join("\n"),
    type: state.type || undefined,
    from: state.from,
    to: state.to,
    sort,
    page,
    per_page: 24,
    blockedIds: blocked.map((channel) => channel.id),
  })
  const songs = result.data?.hits?.map((hit) => hit.document) ?? []

  // Leaves the page number out, so every change starts from the first page.
  const update = (patch: Partial<MusicSearchState>) =>
    setParams(toMusicSearchParams({ ...state, ...patch }), { replace: true })

  function changePage(nextPage: number) {
    const next = new URLSearchParams(params)
    if (nextPage <= 1) next.delete("page")
    else next.set("page", String(nextPage))
    setParams(next)
  }
  function changeSort(value: MusicSearchSort) {
    try {
      localStorage.setItem(SORT_KEY, value)
    } catch {
      /* the preference is optional */
    }
    update({ sort: value })
  }

  return (
    <div className="container mx-auto flex flex-col gap-4">
      <div role="search" className="flex flex-col gap-3">
        <SearchField
          value={state.q}
          onSave={(q) => update({ q })}
          autoFocus={!state.q && !state.type && !hasMusicFilters(state)}
          label={t("musicdex.search.queryPlaceholder")}
        />
        <FilterRow
          onClear={
            hasMusicFilters(state) ? () => update(NO_MUSIC_FILTERS) : undefined
          }
        >
          <ToggleGroup
            variant="outline"
            size="sm"
            spacing={0}
            className="shrink-0"
            aria-label={names.type}
            value={[state.type || "all"]}
            onValueChange={([next]) => {
              if (next)
                update({
                  type: MUSIC_SEARCH_TYPES.find((type) => type === next) ?? "",
                })
            }}
          >
            <ToggleGroupItem value="all">
              {t("views.search.type.all")}
            </ToggleGroupItem>
            {MUSIC_SEARCH_TYPES.map((type) => (
              <ToggleGroupItem key={type} value={type}>
                {t(MUSIC_TYPE_LABELS[type])}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          <TextPill
            icon={MUSIC_ICONS.song}
            label={names.song}
            placeholder={hints.song}
            value={state.song}
            onSave={(song) => update({ song })}
          />
          <TextPill
            icon={MUSIC_ICONS.artist}
            label={names.artist}
            placeholder={hints.artist}
            value={state.artist}
            onSave={(artist) => update({ artist })}
          />
          <ChannelPill
            value={state.channels}
            onChange={(channels) => update({ channels })}
            note={t("musicdex.search.matchAny")}
          />
          {/* A channel already implies its organization. */}
          {state.channels.length === 0 && (
            <OrgPill state={state} update={update} orgs={result.data?.orgs} />
          )}
          {state.org && (
            <SuborgPill
              state={state}
              update={update}
              suborgs={result.data?.suborgs}
            />
          )}
          <DatePill value={state} onChange={update} />
        </FilterRow>
      </div>

      <section className="space-y-4">
        <div className="flex min-h-9 items-center gap-1 border-t pt-3">
          <p
            className="mr-auto text-sm text-muted-foreground tabular-nums"
            aria-live="polite"
          >
            {result.data
              ? tc("musicdex.search.found", result.data.found, {
                  total: result.data.found.toLocaleString(intlLocale(lang)),
                })
              : result.isPending && t("musicdex.search.searching")}
          </p>
          <SimpleSelect
            size="sm"
            variant="text"
            aria-label={t("musicdex.search.sort")}
            value={sort}
            onChange={changeSort}
            options={[
              { value: "relevance", label: t("views.search.sort.relevance") },
              { value: "latest", label: t("musicdex.search.sortLatest") },
              { value: "oldest", label: t("views.search.sort.oldest") },
            ]}
          />
        </div>

        {result.isPending ? null : result.isError ? (
          <ErrorMessage
            error={result.error}
            onRetry={() => void result.refetch()}
          />
        ) : (
          <div
            className={
              result.isPlaceholderData
                ? "opacity-60 transition-opacity"
                : undefined
            }
          >
            {songs.length ? (
              <SongList
                songs={songs}
                source={{
                  id: `search:${params.toString()}`,
                  title: t("musicdex.search.sourceTitle"),
                }}
              />
            ) : (
              <StateMessage
                title={t("musicdex.search.noResults")}
                description={t("musicdex.search.noResultsHint")}
              />
            )}
          </div>
        )}

        {result.data && (
          <>
            {result.data.found > 5000 && page * 24 >= 5000 && (
              <p className="text-sm text-muted-foreground">
                {t("musicdex.search.resultCap", {
                  limit: (5000).toLocaleString(),
                })}
              </p>
            )}
            <div className="flex items-center gap-3">
              <Button
                variant="outline"
                disabled={page <= 1}
                onClick={() => changePage(page - 1)}
              >
                {t("musicdex.channel.previous")}
              </Button>
              <span className="text-sm">
                {t("musicdex.channel.page", { page })}
              </span>
              <Button
                variant="outline"
                disabled={page * 24 >= Math.min(result.data.found, 5000)}
                onClick={() => changePage(page + 1)}
              >
                {t("musicdex.channel.next")}
              </Button>
            </div>
          </>
        )}
      </section>
    </div>
  )
}
