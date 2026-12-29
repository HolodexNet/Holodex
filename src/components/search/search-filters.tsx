import {
  useEffect,
  useEffectEvent,
  useId,
  useState,
  type ReactNode,
} from "react"
import { useQuery } from "@tanstack/react-query"
import { cn } from "cn"

import { ChannelAvatar } from "@/components/common/channel-avatar"
import { SimpleSelect } from "@/components/common/simple-select"
import { CaretDownIcon, MagnifyingGlassIcon, XIcon } from "@/components/icons"
import { OrgIcon } from "@/components/layout/org-selector"
import {
  CATEGORY_ICONS,
  langLabel,
  SONG_LABELS,
  topicLabel,
  TYPE_LABELS,
  useSearchNames,
  type IconType,
} from "@/components/search/search-categories"
import { Button } from "@/components/ui/button"
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
  ComboboxTrigger,
} from "@/components/ui/combobox"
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
import { Input } from "@/components/ui/input"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { Toggle } from "@/components/ui/toggle"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { useDebounced } from "@/hooks/use-debounced"
import { api } from "@/lib/api"
import { TL_LANGS } from "@/lib/consts"
import { intlLocale, useT } from "@/lib/i18n"
import {
  rememberChannel,
  useChannelInfos,
  useFavorites,
  useOrgs,
  useTopics,
} from "@/lib/queries"
import {
  daysBefore,
  formatDay,
  formatDayRange,
  toDay,
} from "@/lib/search-dates"
import {
  hasCriteria,
  hasFilters,
  NO_FILTERS,
  type SearchMode,
  type SearchState,
  type SearchType,
} from "@/lib/search-query"
import type { StaticChannel } from "@/lib/types"
import { channelName } from "@/lib/video"
import { useSettings } from "@/stores/settings"

const TYPING_DELAY = 500
const MAX_OPTIONS = 60

interface FilterProps {
  state: SearchState
  update: (patch: Partial<SearchState>) => void
}

/** Text that is committed once the typing pauses, or by calling `save`. */
function useDraft(value: string, commit: (value: string) => void) {
  const [draft, setDraft] = useState(value)
  const [synced, setSynced] = useState(value)
  const [sent, setSent] = useState<string | null>(null)
  if (value !== synced) {
    setSynced(value)
    setSent(null)
    // Our own change coming back must not undo what was typed since.
    if (value !== sent) setDraft(value)
  }

  const save = (next = draft) => {
    const trimmed = next.trim()
    if (trimmed === value) return
    setSent(trimmed)
    commit(trimmed)
  }
  const onPause = useEffectEvent(() => save())
  useEffect(() => {
    const timer = setTimeout(() => onPause(), TYPING_DELAY)
    return () => clearTimeout(timer)
  }, [draft])

  return { draft, setDraft, save }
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
  const { draft, setDraft, save } = useDraft(state.text, (text) =>
    update({ text })
  )
  const label = t(
    state.mode === "comments"
      ? "views.search.inComments"
      : "component.search.searchVideos"
  )

  return (
    <InputGroup className="h-11 max-w-3xl rounded-2xl bg-card">
      <InputGroupAddon>
        <MagnifyingGlassIcon />
      </InputGroupAddon>
      <InputGroupInput
        type="text"
        inputMode="search"
        enterKeyHint="search"
        autoComplete="off"
        autoFocus={!hasCriteria(state)}
        aria-label={label}
        placeholder={label}
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={(event) => {
          if (event.key !== "Enter" || event.nativeEvent.isComposing) return
          save()
          event.currentTarget.blur()
        }}
      />
      <div className="order-last flex shrink-0 items-center gap-1 pr-1.5">
        {draft && (
          <InputGroupButton
            size="icon-sm"
            className="rounded-xl text-muted-foreground"
            aria-label={t("component.search.removeFilter", [draft])}
            onClick={(event) => {
              setDraft("")
              save("")
              event.currentTarget
                .closest("[data-slot=input-group]")
                ?.querySelector("input")
                ?.focus()
            }}
          >
            <XIcon />
          </InputGroupButton>
        )}
        <span aria-hidden className="h-5 w-px bg-border max-sm:hidden" />
        <ModeSelect
          state={state}
          update={update}
          variant="text"
          className="rounded-xl text-muted-foreground hover:text-foreground max-sm:hidden"
        />
      </div>
    </InputGroup>
  )
}

const pillTrigger = (active: boolean) =>
  cn(
    "flex h-full items-center gap-1.5 rounded-4xl pl-3 text-sm font-medium whitespace-nowrap focus-ring transition-colors",
    active
      ? "pr-1 text-foreground"
      : "pr-3 text-muted-foreground hover:text-foreground aria-expanded:text-foreground"
  )

/** The outline of a filter; once it has a value, it can be cleared in place. */
function Pill({
  active,
  label,
  onClear,
  children,
}: {
  active: boolean
  label: string
  onClear: () => void
  children: ReactNode
}) {
  const { t } = useT()
  return (
    <div
      data-slot="filter-pill"
      className={cn(
        "flex h-8 shrink-0 items-center rounded-4xl border transition-colors",
        active
          ? "border-primary/60 bg-primary/10"
          : "border-input hover:bg-muted has-aria-expanded:bg-muted"
      )}
    >
      {children}
      {active && (
        <button
          type="button"
          aria-label={t("component.search.removeFilter", [label])}
          className="mr-1 flex size-6 items-center justify-center rounded-full text-muted-foreground focus-ring-sm transition-colors hover:bg-foreground/10 hover:text-foreground"
          onClick={(event) => {
            event.currentTarget
              .closest("[data-slot=filter-pill]")
              ?.querySelector("button")
              ?.focus()
            onClear()
          }}
        >
          <XIcon className="size-3.5" />
        </button>
      )}
    </div>
  )
}

function PillLabel({
  icon: Icon,
  label,
  value,
  more = 0,
  active,
}: {
  icon: IconType
  label: string
  value?: string
  /** How many further values there are besides the one shown. */
  more?: number
  active: boolean
}) {
  return (
    <>
      <Icon
        aria-hidden
        className={cn("size-4 shrink-0", active && "text-brand")}
      />
      {value ? (
        <>
          <span className="sr-only">{label}:</span>
          <span className="max-w-44 truncate">{value}</span>
          {more > 0 && (
            <span className="text-muted-foreground tabular-nums">+{more}</span>
          )}
        </>
      ) : (
        label
      )}
      {!active && <CaretDownIcon aria-hidden className="size-3 shrink-0" />}
    </>
  )
}

interface Option {
  value: string
  label: string
  hint?: string | null
  icon?: ReactNode
}

function ListPill({
  icon,
  label,
  note,
  empty,
  selected,
  options,
  query,
  onQueryChange,
  onChange,
  onOpen,
}: {
  icon: IconType
  label: string
  /** How several values combine. */
  note: string
  empty: string
  selected: Option[]
  /** Already narrowed down to `query`. */
  options: Option[]
  query: string
  onQueryChange: (query: string) => void
  onChange: (values: string[]) => void
  onOpen?: () => void
}) {
  const { t } = useT()
  // Taken on opening, so rows stay put while they are ticked.
  const [pinned, setPinned] = useState<Option[]>([])
  const without = (list: Option[], ...others: Option[]) =>
    list.filter((x) => !others.some((other) => other.value === x.value))
  const items = query.trim()
    ? options
    : [
        ...pinned,
        ...without(selected, ...pinned, ...options),
        ...without(options, ...pinned),
      ]

  return (
    <Combobox<Option, true>
      multiple
      autoHighlight
      items={items}
      filter={null}
      value={selected}
      onValueChange={(next) => onChange(next.map((x) => x.value))}
      inputValue={query}
      onInputValueChange={onQueryChange}
      isItemEqualToValue={(a, b) => a.value === b.value}
      itemToStringLabel={(x) => x.label}
      onOpenChange={(open) => {
        if (open) {
          setPinned(selected)
          onOpen?.()
        } else {
          onQueryChange("")
        }
      }}
    >
      <Pill
        active={selected.length > 0}
        label={label}
        onClear={() => onChange([])}
      >
        <ComboboxTrigger
          showIcon={false}
          className={pillTrigger(selected.length > 0)}
        >
          <PillLabel
            icon={icon}
            label={label}
            value={selected[0]?.label}
            more={selected.length - 1}
            active={selected.length > 0}
          />
        </ComboboxTrigger>
      </Pill>
      <ComboboxContent className="w-72 min-w-72" aria-label={label}>
        <ComboboxInput
          showTrigger={false}
          aria-label={label}
          placeholder={t("component.search.searchLabel")}
        />
        <ComboboxEmpty className="py-4">{empty}</ComboboxEmpty>
        <ComboboxList>
          {(option: Option) => (
            <ComboboxItem key={option.value} value={option}>
              {option.icon}
              <span className="truncate">{option.label}</span>
              {option.hint && (
                <span className="ml-auto max-w-24 shrink-0 truncate text-xs text-muted-foreground">
                  {option.hint}
                </span>
              )}
            </ComboboxItem>
          )}
        </ComboboxList>
        {selected.length > 1 && (
          <p className="border-t px-4 py-2.5 text-xs text-muted-foreground">
            {note}
          </p>
        )}
      </ComboboxContent>
    </Combobox>
  )
}

function ChannelPill({ state, update }: FilterProps) {
  const { t } = useT()
  const names = useSearchNames()
  const preferEnglish = useSettings((s) => s.useEnglishName)
  const infos = useChannelInfos(state.channels)
  const { favorites } = useFavorites()
  const [query, setQuery] = useState("")
  const typed = query.trim()
  const lookup = useDebounced(typed, 250)
  const results = useQuery({
    queryKey: ["autocomplete", lookup, "vtuber"],
    queryFn: ({ signal }) => api.autocompleteVtubers(lookup, signal),
    enabled: lookup.length >= 2,
    staleTime: 5 * 60_000,
    placeholderData: (previous) => previous,
  })

  const toOption = (channel: StaticChannel): Option => ({
    value: channel.id,
    label: channelName(channel, preferEnglish),
    hint: channel.org,
    icon: <ChannelAvatar channel={channel} size={24} />,
  })
  // Until something is typed, favorites are the likeliest picks.
  const channels: StaticChannel[] = typed
    ? typed.length >= 2
      ? (results.data?.vtuber ?? [])
      : []
    : favorites.filter((x) => x.type !== "subber").slice(0, MAX_OPTIONS)

  return (
    <ListPill
      icon={CATEGORY_ICONS.channel}
      label={names.channel}
      note={t("views.search.matchAll")}
      empty={
        typed.length < 2
          ? t("component.search.typeToSearch")
          : results.isFetching || lookup !== typed
            ? t("component.search.searching")
            : t("component.search.noMatch")
      }
      selected={state.channels.map((id) =>
        toOption(infos.get(id) ?? { id, name: id })
      )}
      options={channels.map(toOption)}
      query={query}
      onQueryChange={setQuery}
      onChange={(ids) => {
        channels.filter((x) => ids.includes(x.id)).forEach(rememberChannel)
        update({ channels: ids })
      }}
    />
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

function DatePill({ state, update }: FilterProps) {
  const { t, lang } = useT()
  const names = useSearchNames()
  const id = useId()
  const [open, setOpen] = useState(false)
  const locale = intlLocale(lang)
  const { from, to } = state
  const active = !!(from || to)

  const today = new Date()
  const year = today.getFullYear()
  const ranges = [
    ...[7, 30].map((days) => ({
      label: t("views.search.lastDays", [days]),
      from: toDay(daysBefore(today, days)),
      to: "",
      className: "col-span-3",
    })),
    ...[0, 1, 2, 3, 4, 5].map((ago) => ({
      label: String(year - ago),
      from: `${year - ago}-01-01`,
      to: `${year - ago}-12-31`,
      className: "col-span-2 tabular-nums",
    })),
  ]

  const current = ranges.find((x) => x.from === from && x.to === to)
  let value = current?.label ?? ""
  if (active && !current) {
    if (from && to) value = formatDayRange(from, to, locale)
    else if (from) value = `${names.from} ${formatDay(from, locale)}`
    else value = `${names.to} ${formatDay(to, locale)}`
  }
  const label = t("views.search.dateRange")

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Pill
        active={active}
        label={label}
        onClear={() => update({ from: "", to: "" })}
      >
        <PopoverTrigger className={pillTrigger(active)}>
          <PillLabel
            icon={CATEGORY_ICONS.from}
            label={label}
            value={value}
            active={active}
          />
        </PopoverTrigger>
      </Pill>
      <PopoverContent align="start" className="w-80" aria-label={label}>
        <div className="grid grid-cols-6 gap-2">
          {ranges.map((range) => (
            <Toggle
              key={range.label}
              variant="outline"
              size="sm"
              className={cn(
                "aria-pressed:border-primary/60 aria-pressed:bg-primary/10",
                range.className
              )}
              pressed={range === current}
              onPressedChange={(pressed) => {
                update(
                  pressed
                    ? { from: range.from, to: range.to }
                    : { from: "", to: "" }
                )
                setOpen(false)
              }}
            >
              {range.label}
            </Toggle>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-2 border-t pt-4">
          {(["from", "to"] as const).map((edge) => (
            <div key={edge} className="flex min-w-0 flex-col gap-1.5">
              <label
                htmlFor={`${id}-${edge}`}
                className="text-xs text-muted-foreground"
              >
                {names[edge]}
              </label>
              <Input
                id={`${id}-${edge}`}
                type="date"
                value={state[edge]}
                min={edge === "to" ? from || undefined : undefined}
                max={edge === "from" ? to || toDay(today) : undefined}
                onChange={(event) => update({ [edge]: event.target.value })}
              />
            </div>
          ))}
        </div>
      </PopoverContent>
    </Popover>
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

function DescriptionPill({ state, update }: FilterProps) {
  const { t } = useT()
  const names = useSearchNames()
  const [open, setOpen] = useState(false)
  const { draft, setDraft, save } = useDraft(state.description, (description) =>
    update({ description })
  )
  const active = !!state.description

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Pill
        active={active}
        label={names.description}
        onClear={() => {
          setDraft("")
          save("")
        }}
      >
        <PopoverTrigger className={pillTrigger(active)}>
          <PillLabel
            icon={CATEGORY_ICONS.description}
            label={names.description}
            value={state.description}
            active={active}
          />
        </PopoverTrigger>
      </Pill>
      <PopoverContent
        align="start"
        className="w-80 gap-2"
        aria-label={names.description}
      >
        <Input
          enterKeyHint="search"
          autoComplete="off"
          aria-label={names.description}
          placeholder={t("component.search.hints.description")}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== "Enter" || event.nativeEvent.isComposing) return
            save()
            setOpen(false)
          }}
        />
        <p className="px-1 text-xs text-muted-foreground">
          {t("views.search.syntaxHint")}
        </p>
      </PopoverContent>
    </Popover>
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
    <div
      role="group"
      aria-label={t("views.home.filters")}
      className="no-scrollbar flex items-center gap-2 max-sm:-mx-3 max-sm:-my-1 max-sm:overflow-x-auto max-sm:px-3 max-sm:py-1 sm:flex-wrap"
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
      <ChannelPill state={state} update={update} />
      <OrgPill state={state} update={update} />
      <TopicPill state={state} update={update} />
      {state.mode === "videos" && (
        <>
          <DatePill state={state} update={update} />
          <SongPill state={state} update={update} />
          <DescriptionPill state={state} update={update} />
        </>
      )}
      {hasFilters(state) && (
        <Button
          variant="ghost"
          size="sm"
          className="text-muted-foreground"
          onClick={() => update(NO_FILTERS)}
        >
          {t("views.search.clearFilters")}
        </Button>
      )}
    </div>
  )
}
