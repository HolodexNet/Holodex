import { useState } from "react"

import { SimpleSelect } from "@/components/common/simple-select"
import { OrgIcon } from "@/components/layout/org-selector"
import {
  ChannelPill,
  DatePill,
  FilterRow,
  ListPill,
  MAX_OPTIONS,
  Pill,
  PillLabel,
  pillTrigger,
  SearchField,
  type Option,
} from "@/components/search/filter-pills"
import {
  CATEGORY_ICONS,
  langLabel,
  SONG_LABELS,
  topicLabel,
  TYPE_LABELS,
  useSearchNames,
} from "@/components/search/search-categories"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { TL_LANGS } from "@/lib/consts"
import { useT } from "@/lib/i18n"
import { useOrgs, useTopics } from "@/lib/queries"
import {
  hasCriteria,
  hasFilters,
  NO_FILTERS,
  type SearchMode,
  type SearchState,
  type SearchType,
} from "@/lib/search-query"
import { useSettings } from "@/stores/settings"

interface FilterProps {
  state: SearchState
  update: (patch: Partial<SearchState>) => void
}

function ModeSelect({
  state,
  update,
  variant,
  className,
}: FilterProps & { variant?: "text"; className?: string }) {
  const { t } = useT()
  return (
    <SimpleSelect<SearchMode>
      size="sm"
      variant={variant}
      className={className}
      aria-label={t("views.search.searchIn")}
      value={state.mode}
      onChange={(mode) => update({ mode })}
      options={[
        { value: "videos", label: t("views.search.inTitles") },
        { value: "comments", label: t("views.search.inComments") },
      ]}
    />
  )
}

export function SearchTextField({ state, update }: FilterProps) {
  const { t } = useT()
  return (
    <SearchField
      value={state.text}
      onSave={(text) => update({ text })}
      autoFocus={!hasCriteria(state)}
      label={t(
        state.mode === "comments"
          ? "views.search.inComments"
          : "component.search.searchVideos"
      )}
    >
      <span aria-hidden className="h-5 w-px bg-border max-sm:hidden" />
      <ModeSelect
        state={state}
        update={update}
        variant="text"
        className="rounded-xl text-muted-foreground hover:text-foreground max-sm:hidden"
      />
    </SearchField>
  )
}

function OrgPill({ state, update }: FilterProps) {
  const { t } = useT()
  const names = useSearchNames()
  const orgs = useOrgs()
  const [query, setQuery] = useState("")
  const needle = query.trim().toLowerCase()

  const toOption = (name: string): Option => {
    const org = orgs.data?.find((x) => x.name === name) ?? { name }
    return {
      value: name,
      label: name,
      hint: org.name_jp === name ? null : org.name_jp,
      icon: <OrgIcon org={org} className="size-6" />,
    }
  }

  return (
    <ListPill
      icon={CATEGORY_ICONS.org}
      label={names.org}
      note={t("views.search.matchAll")}
      empty={t(
        orgs.isPending
          ? "component.search.searching"
          : "component.search.noMatch"
      )}
      selected={state.orgs.map(toOption)}
      options={(orgs.data ?? [])
        .filter(
          (org) =>
            org.name.toLowerCase().includes(needle) ||
            org.name_jp?.toLowerCase().includes(needle)
        )
        .slice(0, MAX_OPTIONS)
        .map((org) => toOption(org.name))}
      query={query}
      onQueryChange={setQuery}
      onChange={(next) => update({ orgs: next })}
    />
  )
}

function TopicPill({ state, update }: FilterProps) {
  const { t } = useT()
  const names = useSearchNames()
  const [opened, setOpened] = useState(false)
  const topics = useTopics(opened)
  const [query, setQuery] = useState("")
  const needle = query.trim().toLowerCase()
  const toOption = (id: string): Option => ({
    value: id,
    label: topicLabel(id),
  })

  return (
    <ListPill
      icon={CATEGORY_ICONS.topic}
      label={names.topic}
      note={t("views.search.matchAny")}
      empty={t(
        topics.isPending
          ? "component.search.searching"
          : "component.search.noMatch"
      )}
      selected={state.topics.map(toOption)}
      options={(topics.data ?? [])
        .map((topic) => toOption(topic.id))
        .filter(
          (x) =>
            x.label.toLowerCase().includes(needle) ||
            x.value.toLowerCase().includes(needle)
        )
        .slice(0, MAX_OPTIONS)}
      query={query}
      onQueryChange={setQuery}
      onChange={(next) => update({ topics: next })}
      onOpen={() => setOpened(true)}
    />
  )
}

function SongPill({ state, update }: FilterProps) {
  const { t } = useT()
  const names = useSearchNames()
  const active = !!state.song

  return (
    <DropdownMenu>
      <Pill
        active={active}
        label={names.song}
        onClear={() => update({ song: "" })}
      >
        <DropdownMenuTrigger className={pillTrigger(active)}>
          <PillLabel
            icon={CATEGORY_ICONS.song}
            label={names.song}
            value={active ? t(SONG_LABELS[state.song]) : undefined}
            active={active}
          />
        </DropdownMenuTrigger>
      </Pill>
      <DropdownMenuContent className="w-auto">
        <DropdownMenuRadioGroup
          value={state.song}
          onValueChange={(song) =>
            update({ song: song as SearchState["song"] })
          }
        >
          {(["", "none", "one", "many"] as const).map((song) => (
            <DropdownMenuRadioItem key={song} value={song} closeOnClick>
              {t(SONG_LABELS[song])}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function ClipLanguagePill({ state, update }: FilterProps) {
  const { t } = useT()
  const clipLangs = useSettings((s) => s.clipLangs)
  const active = state.langs !== null
  const langs = state.langs ?? clipLangs
  const label = t("views.search.clipLanguages")

  return (
    <DropdownMenu>
      <Pill
        active={active}
        label={label}
        onClear={() => update({ langs: null })}
      >
        <DropdownMenuTrigger className={pillTrigger(active)}>
          <PillLabel
            icon={CATEGORY_ICONS.lang}
            label={label}
            value={
              langs.length
                ? langLabel(langs[0])
                : active
                  ? t("views.search.type.all")
                  : undefined
            }
            more={langs.length - 1}
            active={active}
          />
        </DropdownMenuTrigger>
      </Pill>
      <DropdownMenuContent className="w-64">
        <DropdownMenuGroup>
          <DropdownMenuLabel>
            {active ? label : t("views.search.clipLanguagesDefault")}
          </DropdownMenuLabel>
          {TL_LANGS.map(({ value, text }) => (
            <DropdownMenuCheckboxItem
              key={value}
              checked={langs.includes(value)}
              onCheckedChange={(checked) =>
                update({
                  langs: checked
                    ? [...langs, value]
                    : langs.filter((x) => x !== value),
                })
              }
            >
              {text}
            </DropdownMenuCheckboxItem>
          ))}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** Every filter of the search page; each one shows its own value. */
export function SearchFilterBar({ state, update }: FilterProps) {
  const { t } = useT()
  const names = useSearchNames()
  const types: SearchType[] = ["all", "stream", "clip"]
  // Rarely wanted, so it only shows up once the search bar has set it.
  if (state.type === "placeholder") types.push("placeholder")

  return (
    <FilterRow
      onClear={hasFilters(state) ? () => update(NO_FILTERS) : undefined}
    >
      <ModeSelect
        state={state}
        update={update}
        className="shrink-0 sm:hidden"
      />
      <ToggleGroup
        variant="outline"
        size="sm"
        spacing={0}
        className="shrink-0"
        aria-label={names.type}
        value={[state.type]}
        onValueChange={(next) => {
          const type = next[0] as SearchType | undefined
          if (type) update({ type })
        }}
      >
        {types.map((type) => (
          <ToggleGroupItem key={type} value={type}>
            {t(TYPE_LABELS[type])}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      {state.type === "clip" && (
        <ClipLanguagePill state={state} update={update} />
      )}
      <ChannelPill
        value={state.channels}
        onChange={(channels) => update({ channels })}
        note={t("views.search.matchAll")}
      />
      <OrgPill state={state} update={update} />
      <TopicPill state={state} update={update} />
      {state.mode === "videos" && (
        <>
          <DatePill value={state} onChange={update} />
          <SongPill state={state} update={update} />
        </>
      )}
    </FilterRow>
  )
}
