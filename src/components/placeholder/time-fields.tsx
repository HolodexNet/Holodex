import { useId, useMemo } from "react"

import { SimpleSelect } from "@/components/common/simple-select"
import { MinusIcon, PlusIcon } from "@/components/icons"
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
  FieldTitle,
} from "@/components/ui/field"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
  InputGroupText,
} from "@/components/ui/input-group"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { intlLocale, useT } from "@/lib/i18n"
import { clockText, parseClock } from "@/lib/placeholder"
import { getLocalTimeZone, LOCAL_TIME_ZONE } from "@/lib/time"
import { useSettings } from "@/stores/settings"

const DAY_MINUTES = 24 * 60
/** The latest that `parseClock` reads, for nights that run past midnight. */
const LATEST = 30 * 60

/** The start time as text, so that a schedule's `25:00` can be typed as is. */
export function ClockField({
  id,
  value,
  onChange,
  error,
}: {
  id: string
  value: string
  onChange: (value: string) => void
  error?: string
}) {
  const { t } = useT()
  const nudge = (by: number) => {
    const current = parseClock(value)
    // Evening in Japan is where most streams are.
    let next = current === null ? 21 * 60 : current + by
    if (next < 0) next += DAY_MINUTES
    if (next >= LATEST) next -= DAY_MINUTES
    onChange(clockText(next))
  }

  return (
    <Field data-invalid={!!error || undefined}>
      <FieldLabel htmlFor={id}>{t("placeholderForm.time")}</FieldLabel>
      <InputGroup className="h-12">
        <InputGroupAddon>
          <InputGroupButton
            size="icon-sm"
            aria-label={t("placeholderForm.earlier")}
            title={t("placeholderForm.earlier")}
            onClick={() => nudge(-30)}
          >
            <MinusIcon />
          </InputGroupButton>
        </InputGroupAddon>
        <InputGroupInput
          id={id}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onBlur={() => {
            const minutes = parseClock(value)
            if (minutes !== null) onChange(clockText(minutes))
          }}
          onKeyDown={(event) => {
            if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return
            event.preventDefault()
            nudge(event.key === "ArrowUp" ? 5 : -5)
          }}
          inputMode="numeric"
          autoComplete="off"
          placeholder="21:00"
          aria-invalid={!!error || undefined}
          aria-describedby={`${id}-hint`}
          className="text-center text-xl font-semibold tabular-nums placeholder:font-normal placeholder:text-muted-foreground/60 md:text-xl"
        />
        <InputGroupAddon align="inline-end">
          <InputGroupButton
            size="icon-sm"
            aria-label={t("placeholderForm.later")}
            title={t("placeholderForm.later")}
            onClick={() => nudge(30)}
          >
            <PlusIcon />
          </InputGroupButton>
        </InputGroupAddon>
      </InputGroup>
      {error ? (
        <FieldError id={`${id}-hint`}>{error}</FieldError>
      ) : (
        <FieldDescription id={`${id}-hint`} className="text-xs">
          {t("placeholderForm.timeHint")}
        </FieldDescription>
      )}
    </Field>
  )
}

/** Where announcements tend to come from, after Japan and the viewer's own. */
const COMMON_ZONES = [
  "America/Los_Angeles",
  "America/New_York",
  "Europe/London",
  "Asia/Jakarta",
  "Asia/Seoul",
  "Asia/Taipei",
  "UTC",
]

function zoneLabel(timeZone: string, locale: string, at: number) {
  const name = (timeZoneName: "long" | "shortOffset") =>
    new Intl.DateTimeFormat(locale, { timeZone, timeZoneName })
      .formatToParts(at)
      .find((part) => part.type === "timeZoneName")?.value
  try {
    return `${name("long")} (${name("shortOffset")})`
  } catch {
    // A zone from the settings that this browser doesn't know.
    return null
  }
}

export function ZoneField({
  id,
  value,
  onChange,
  at,
}: {
  id: string
  value: string
  onChange: (timeZone: string) => void
  /** The moment whose daylight saving time applies. */
  at: number
}) {
  const { t, lang } = useT()
  const preferred = useSettings((s) => s.timestampTimeZones)
  const options = useMemo(() => {
    const local = getLocalTimeZone()
    const zones = new Set([
      "Asia/Tokyo",
      local,
      ...preferred.filter((zone) => zone !== LOCAL_TIME_ZONE),
      ...COMMON_ZONES,
    ])
    return [...zones].flatMap((zone) => {
      const label = zoneLabel(zone, intlLocale(lang), at)
      return label ? [{ value: zone, label }] : []
    })
  }, [preferred, lang, at])

  return (
    <Field>
      <FieldLabel htmlFor={id}>{t("placeholderForm.timeZone")}</FieldLabel>
      <SimpleSelect
        id={id}
        value={value}
        onChange={onChange}
        options={options}
        className="w-full"
      />
    </Field>
  )
}

const LENGTHS = [30, 60, 90, 120, 180]

export function LengthField({
  value,
  onChange,
  error,
}: {
  /** Minutes, as typed. */
  value: string
  onChange: (value: string) => void
  error?: string
}) {
  const { t, lang } = useT()
  const id = useId()
  const label = (minutes: number) => {
    const hours = minutes >= 60
    return new Intl.NumberFormat(intlLocale(lang), {
      style: "unit",
      unit: hours ? "hour" : "minute",
      unitDisplay: "short",
    }).format(hours ? minutes / 60 : minutes)
  }

  return (
    <Field data-invalid={!!error || undefined}>
      <FieldTitle id={`${id}-label`}>{t("placeholderForm.length")}</FieldTitle>
      <div className="flex flex-wrap items-center gap-2">
        <ToggleGroup
          variant="outline"
          size="sm"
          className="flex-wrap"
          spacing={1.5}
          aria-labelledby={`${id}-label`}
          value={[value]}
          onValueChange={(next) => {
            if (next[0]) onChange(next[0])
          }}
        >
          {LENGTHS.map((minutes) => (
            <ToggleGroupItem key={minutes} value={String(minutes)}>
              {label(minutes)}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <InputGroup className="h-8 w-32">
          <InputGroupInput
            type="number"
            min={1}
            value={value}
            onChange={(event) => onChange(event.target.value)}
            aria-labelledby={`${id}-label`}
            aria-describedby={`${id}-hint`}
            aria-invalid={!!error || undefined}
            className="[appearance:textfield] tabular-nums [&::-webkit-inner-spin-button]:appearance-none"
          />
          <InputGroupAddon align="inline-end">
            <InputGroupText>{t("placeholderForm.minutes")}</InputGroupText>
          </InputGroupAddon>
        </InputGroup>
      </div>
      {error ? (
        <FieldError id={`${id}-hint`}>{error}</FieldError>
      ) : (
        <FieldDescription id={`${id}-hint`} className="text-xs">
          {t("placeholderForm.lengthHint")}
        </FieldDescription>
      )}
    </Field>
  )
}
