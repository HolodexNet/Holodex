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
import { CaretDownIcon, MagnifyingGlassIcon, XIcon } from "@/components/icons"
import {
  CATEGORY_ICONS,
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
import { useDebounced } from "@/hooks/use-debounced"
import { api } from "@/lib/api"
import { intlLocale, useT } from "@/lib/i18n"
import { rememberChannel, useChannelInfos, useFavorites } from "@/lib/queries"
import {
  daysBefore,
  formatDay,
  formatDayRange,
  toDay,
} from "@/lib/search-dates"
import type { StaticChannel } from "@/lib/types"
import { channelName } from "@/lib/video"
import { useSettings } from "@/stores/settings"

const TYPING_DELAY = 500
export const MAX_OPTIONS = 60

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

/** The words of a search, committed as they are typed. */
export function SearchField({
  value,
  onSave,
  label,
  autoFocus,
  children,
}: {
  value: string
  onSave: (value: string) => void
  label: string
  autoFocus?: boolean
  /** Controls at the end of the field. */
  children?: ReactNode
}) {
  const { t } = useT()
  const { draft, setDraft, save } = useDraft(value, onSave)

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
        autoFocus={autoFocus}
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
        {children}
      </div>
    </InputGroup>
  )
}

/** The filters of a search page, in one line that scrolls on phones. */
export function FilterRow({
  onClear,
  children,
}: {
  /** Left out while there is nothing to clear. */
  onClear?: () => void
  children: ReactNode
}) {
  const { t } = useT()
  return (
    <div
      role="group"
      aria-label={t("views.home.filters")}
      className="no-scrollbar flex items-center gap-2 max-sm:-mx-3 max-sm:-my-1 max-sm:overflow-x-auto max-sm:px-3 max-sm:py-1 sm:flex-wrap"
    >
      {children}
      {onClear && (
        <Button
          variant="ghost"
          size="sm"
          className="text-muted-foreground"
          onClick={onClear}
        >
          {t("views.search.clearFilters")}
        </Button>
      )}
    </div>
  )
}

export const pillTrigger = (active: boolean) =>
  cn(
    "flex h-full items-center gap-1.5 rounded-4xl pl-3 text-sm font-medium whitespace-nowrap focus-ring transition-colors",
    active
      ? "pr-1 text-foreground"
      : "pr-3 text-muted-foreground hover:text-foreground aria-expanded:text-foreground"
  )

/** The outline of a filter; once it has a value, it can be cleared in place. */
export function Pill({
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

export function PillLabel({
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

export interface Option {
  value: string
  label: string
  hint?: string | null
  icon?: ReactNode
}

export function ListPill({
  single = false,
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
  /** Picking a value replaces the previous one and closes the list. */
  single?: boolean
  icon: IconType
  label: string
  /** How several values combine. */
  note?: string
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
  const [open, setOpen] = useState(false)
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

  const toggle = (next: boolean) => {
    setOpen(next)
    if (next) {
      setPinned(selected)
      onOpen?.()
    } else {
      onQueryChange("")
    }
  }

  return (
    <Combobox<Option, true>
      multiple
      autoHighlight
      items={items}
      filter={null}
      value={selected}
      onValueChange={(next) => {
        onChange(
          (single ? without(next, ...selected) : next).map((x) => x.value)
        )
        if (single) toggle(false)
      }}
      inputValue={query}
      onInputValueChange={onQueryChange}
      isItemEqualToValue={(a, b) => a.value === b.value}
      itemToStringLabel={(x) => x.label}
      open={open}
      onOpenChange={toggle}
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
        {note && selected.length > 1 && (
          <p className="border-t px-4 py-2.5 text-xs text-muted-foreground">
            {note}
          </p>
        )}
      </ComboboxContent>
    </Combobox>
  )
}

export function ChannelPill({
  value,
  onChange,
  note,
}: {
  value: string[]
  onChange: (ids: string[]) => void
  note: string
}) {
  const { t } = useT()
  const names = useSearchNames()
  const preferEnglish = useSettings((s) => s.useEnglishName)
  const infos = useChannelInfos(value)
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
      note={note}
      empty={
        typed.length < 2
          ? t("component.search.typeToSearch")
          : results.isFetching || lookup !== typed
            ? t("component.search.searching")
            : t("component.search.noMatch")
      }
      selected={value.map((id) => toOption(infos.get(id) ?? { id, name: id }))}
      options={channels.map(toOption)}
      query={query}
      onQueryChange={setQuery}
      onChange={(ids) => {
        channels.filter((x) => ids.includes(x.id)).forEach(rememberChannel)
        onChange(ids)
      }}
    />
  )
}

/** Typing a year passes through 0002 and 0020, so it waits like text does. */
function DateInput({
  value,
  onSave,
  ...props
}: {
  id: string
  value: string
  min?: string
  max?: string
  onSave: (value: string) => void
}) {
  const { draft, setDraft, save } = useDraft(value, onSave)
  return (
    <Input
      {...props}
      type="date"
      value={draft}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={() => save()}
    />
  )
}

interface DateRange {
  from: string
  to: string
}

export function DatePill({
  value: range,
  onChange,
}: {
  value: DateRange
  onChange: (range: DateRange) => void
}) {
  const { t, lang } = useT()
  const names = useSearchNames()
  const id = useId()
  const [open, setOpen] = useState(false)
  const locale = intlLocale(lang)
  const { from, to } = range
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
        onClear={() => onChange({ from: "", to: "" })}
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
          {ranges.map((preset) => (
            <Toggle
              key={preset.label}
              variant="outline"
              size="sm"
              className={cn(
                "aria-pressed:border-primary/60 aria-pressed:bg-primary/10",
                preset.className
              )}
              pressed={preset === current}
              onPressedChange={(pressed) => {
                onChange(
                  pressed
                    ? { from: preset.from, to: preset.to }
                    : { from: "", to: "" }
                )
                setOpen(false)
              }}
            >
              {preset.label}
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
              <DateInput
                id={`${id}-${edge}`}
                value={range[edge]}
                min={edge === "to" ? from || undefined : undefined}
                max={edge === "from" ? to || toDay(today) : undefined}
                onSave={(day) => onChange({ from, to, [edge]: day })}
              />
            </div>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  )
}

export function TextPill({
  icon,
  label,
  placeholder,
  value,
  onSave,
}: {
  icon: IconType
  label: string
  placeholder: string
  value: string
  onSave: (value: string) => void
}) {
  const [open, setOpen] = useState(false)
  const { draft, setDraft, save } = useDraft(value, onSave)
  const active = !!value

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Pill
        active={active}
        label={label}
        onClear={() => {
          setDraft("")
          save("")
        }}
      >
        <PopoverTrigger className={pillTrigger(active)}>
          <PillLabel icon={icon} label={label} value={value} active={active} />
        </PopoverTrigger>
      </Pill>
      <PopoverContent align="start" className="w-80" aria-label={label}>
        <Input
          enterKeyHint="search"
          autoComplete="off"
          aria-label={label}
          placeholder={placeholder}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== "Enter" || event.nativeEvent.isComposing) return
            save()
            setOpen(false)
          }}
        />
      </PopoverContent>
    </Popover>
  )
}
