import {
  useId,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react"
import { Link } from "react-router"
import { useMutation } from "@tanstack/react-query"
import { cn } from "cn"
import { toast } from "sonner"

import { focusFirstProblem } from "@/components/common/focus-first-problem"
import { TextField } from "@/components/common/text-field"
import {
  CalendarBlankIcon,
  ClockCountdownIcon,
  WarningIcon,
} from "@/components/icons"
import { Button } from "@/components/ui/button"
import { Callout } from "@/components/ui/callout"
import { cardVariants } from "@/components/ui/card"
import { Field, FieldDescription, FieldTitle } from "@/components/ui/field"
import { Spinner } from "@/components/ui/spinner"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { useNowMinutes } from "@/hooks/use-now"
import { api, ApiError } from "@/lib/api"
import { useT, type Translator } from "@/lib/i18n"
import {
  addDays,
  buildPlaceholder,
  draftIssues,
  draftStart,
  draftVideo,
  FEED_HORIZON_MS,
  findClash,
  guessType,
  readSaveResponse,
  serverMessage,
  TITLE_MAX,
  TITLE_MIN,
  zonedDay,
  zonedTime,
  type DraftField,
  type DraftIssue,
  type PlaceholderDraft,
  type PlaceholderInvite,
  type PlaceholderWrite,
} from "@/lib/placeholder"
import { isPlaceholderEntry, placeholderPath } from "@/lib/placeholder-entry"
import { showPlaceholder, useChannelSchedule } from "@/lib/placeholder-queries"
import { formatAbsoluteInTimeZones } from "@/lib/time"
import type {
  PlaceholderCertainty,
  PlaceholderCredits,
  User,
  Video,
} from "@/lib/types"
import { videoTitle } from "@/lib/video"
import { useSettings } from "@/stores/settings"
import { ChannelField } from "./channel-field"
import { DayPicker } from "./day-picker"
import { DeletePlaceholder } from "./delete-placeholder"
import { PreviewCard } from "./preview-card"
import { ScheduleList } from "./schedule-list"
import { ClockField, LengthField, ZoneField } from "./time-fields"
import { TypePicker } from "./type-picker"

const SAVE_TIMEOUT_MS = 20_000

/** Who the entry is credited to, and what lets them save it. */
export type PlaceholderAccess =
  { kind: "editor"; user: User } | { kind: "invite"; invite: PlaceholderInvite }

function issueText(t: Translator["t"], issue: DraftIssue): string {
  switch (issue) {
    case "channelMissing":
      return t("placeholderForm.errors.channelMissing")
    case "titleShort":
      return t("placeholderForm.errors.titleShort", { min: TITLE_MIN })
    case "titleLong":
      return t("placeholderForm.errors.titleLong", { max: TITLE_MAX })
    case "linkMissing":
      return t("placeholderForm.errors.linkMissing")
    case "linkInvalid":
      return t("placeholderForm.errors.linkInvalid")
    case "timeMissing":
      return t("placeholderForm.errors.timeMissing")
    case "timeInvalid":
      return t("placeholderForm.errors.timeInvalid")
    case "timePast":
      return t("placeholderForm.errors.timePast")
    case "minutesInvalid":
      return t("placeholderForm.errors.minutesInvalid")
  }
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  const id = useId()
  return (
    <section aria-labelledby={id} className="grid gap-6 p-4 md:p-6">
      <h2 id={id} className="text-base font-semibold">
        {title}
      </h2>
      {children}
    </section>
  )
}

/**
 * Creates a placeholder, or changes the one in `existing`. After creating one
 * the form stays, with the channel and link filled in: a schedule post usually
 * announces a whole week.
 */
export function PlaceholderForm({
  initial,
  existing,
  access,
  onDone,
}: {
  initial: PlaceholderDraft
  existing?: Video
  /** `null` once a session has ended, which must not cost anyone the draft. */
  access: PlaceholderAccess | null
  /** The existing entry was saved or deleted. */
  onDone: () => void
}) {
  const { t, lang } = useT()
  const id = useId()
  const formRef = useRef<HTMLFormElement>(null)
  const titleRef = useRef<HTMLInputElement>(null)
  const now = useNowMinutes()
  const preferEnglish = useSettings((s) => s.useEnglishName)
  const displayZones = useSettings((s) => s.timestampTimeZones)
  const [draft, setDraft] = useState(initial)
  const [typeChosen, setTypeChosen] = useState(!!existing)
  const [credit, setCredit] = useState(
    access?.kind === "editor" ? access.user.username : ""
  )
  const [touched, setTouched] = useState(false)
  const [added, setAdded] = useState<string[]>([])

  const editing = !!existing
  const token = access?.kind === "invite" ? access.invite.token : undefined
  const start = draftStart(draft)
  const issues = draftIssues(draft, now, editing)
  const creditMissing = access?.kind === "editor" && !credit.trim()

  const query = useChannelSchedule(draft.channel?.id)
  const schedule = useMemo(
    () => (query.data ?? []).filter((video) => video.id !== existing?.id),
    [query.data, existing?.id]
  )
  const busyDays = useMemo(
    () =>
      new Set(
        schedule.flatMap((video) =>
          video.available_at
            ? [zonedDay(new Date(video.available_at).getTime(), draft.timeZone)]
            : []
        )
      ),
    [schedule, draft.timeZone]
  )

  const save = useMutation({
    mutationFn: async ({ body }: { body: PlaceholderWrite; video: Video }) =>
      readSaveResponse(
        await api.savePlaceholder(
          body,
          token,
          AbortSignal.timeout(SAVE_TIMEOUT_MS)
        )
      ),
    onSuccess: (result, { video }) => {
      if (result.kind !== "saved") return
      const saved = { ...video, id: result.id }
      showPlaceholder(saved)
      toast.success(
        t(editing ? "placeholderForm.updated" : "placeholderForm.created"),
        { description: videoTitle(saved, preferEnglish) }
      )
      if (editing) {
        onDone()
        return
      }
      setAdded((ids) => [...ids, saved.id])
      setDraft((current) => ({
        ...current,
        title: "",
        jpTitle: "",
        thumbnail: "",
        clock: "",
      }))
      setTouched(false)
      // On a phone this would throw up the keyboard over the confirmation.
      if (window.matchMedia("(pointer: fine)").matches)
        titleRef.current?.focus()
    },
  })

  const update = (patch: Partial<PlaceholderDraft>) => {
    setDraft((current) => ({ ...current, ...patch }))
    // What the server said was about the draft as it was sent.
    if (!save.isPending) save.reset()
  }
  const changeLink = (link: string) => {
    const type = typeChosen ? null : guessType(link)
    update(type ? { link, type } : { link })
  }

  const issue = (field: DraftField) => {
    const found = issues[field]
    // Too long, or not a time, is worth saying while it's being typed.
    const early =
      found === "titleLong" || found === "timePast" || found === "timeInvalid"
    return found && (touched || early) ? issueText(t, found) : undefined
  }

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!access || save.isPending) return
    setTouched(true)
    if (!draft.channel || Object.keys(issues).length > 0 || creditMissing) {
      focusFirstProblem(formRef.current)
      return
    }
    const credits: PlaceholderCredits =
      access.kind === "editor"
        ? { editor: { name: credit.trim(), user: String(access.user.id) } }
        : {
            discord: {
              name: access.invite.server,
              link: access.invite.link,
              user: access.invite.user,
            },
          }
    save.mutate({
      body: buildPlaceholder(draft, credits, existing?.id),
      video: draftVideo(draft, draft.channel, existing?.id ?? "", credits),
    })
  }

  const clash =
    editing || start === null
      ? null
      : save.data?.kind === "clash"
        ? save.data.video
        : findClash(schedule, draft.type, start)
  const inZone = (time: number | string) =>
    formatAbsoluteInTimeZones(time, lang, [draft.timeZone])[0]?.value ?? ""

  return (
    <form
      ref={formRef}
      noValidate
      onSubmit={submit}
      className="grid items-start gap-6 @4xl:grid-cols-[minmax(0,1fr)_20rem]"
    >
      <div
        className={cn(cardVariants({ radius: "3xl" }), "@container divide-y")}
      >
        <Section title={t("placeholderForm.what")}>
          <ChannelField
            id={`${id}-channel`}
            channel={draft.channel}
            onChange={(channel) => update({ channel })}
            locked={editing}
            error={issue("channel")}
          />
          <TextField
            id={`${id}-link`}
            label={t("placeholderForm.link")}
            hint={t("placeholderForm.linkHint")}
            value={draft.link}
            onChange={changeLink}
            type="url"
            inputMode="url"
            placeholder="https://x.com/…"
            error={issue("link")}
          />
          <TypePicker
            value={draft.type}
            onChange={(type) => {
              setTypeChosen(true)
              update({ type })
            }}
          />
          <TextField
            ref={titleRef}
            id={`${id}-title`}
            label={t("placeholderForm.title")}
            value={draft.title}
            onChange={(title) => update({ title })}
            error={issue("title")}
          />
          <TextField
            id={`${id}-jp-title`}
            label={t("placeholderForm.jpTitle")}
            hint={t("placeholderForm.jpTitleHint")}
            value={draft.jpTitle}
            onChange={(jpTitle) => update({ jpTitle })}
            lang="ja"
          />
        </Section>

        <Section title={t("placeholderForm.when")}>
          <div className="grid gap-6 @xl:grid-cols-[17rem_minmax(0,1fr)] @xl:gap-8">
            <DayPicker
              value={draft.day}
              onChange={(day) => update({ day })}
              today={zonedDay(now, draft.timeZone)}
              min={addDays(zonedDay(now, draft.timeZone), -1)}
              marked={busyDays}
            />
            <div className="grid content-start gap-5">
              <ClockField
                id={`${id}-time`}
                value={draft.clock}
                onChange={(clock) => update({ clock })}
                error={issue("time")}
              />
              <ZoneField
                id={`${id}-zone`}
                value={draft.timeZone}
                onChange={(timeZone) => update({ timeZone })}
                at={start ?? now}
              />
              <CertaintyField
                value={draft.certainty}
                onChange={(certainty) => update({ certainty })}
              />
            </div>
          </div>
          {start !== null && (
            <Callout className="[&>svg]:mt-0.5" aria-live="polite">
              <CalendarBlankIcon />
              <div className="flex min-w-0 flex-1 flex-wrap gap-x-6 gap-y-1 tabular-nums">
                {formatAbsoluteInTimeZones(start, lang, [
                  draft.timeZone,
                  ...displayZones,
                ]).map(({ timeZone, value }, index) => (
                  <span
                    key={timeZone}
                    className={
                      index === 0 ? "font-medium" : "text-muted-foreground"
                    }
                  >
                    {value}
                  </span>
                ))}
              </div>
            </Callout>
          )}
          {clash && (
            <Callout tone="warning" role="status">
              <WarningIcon />
              <div className="grid min-w-0 flex-1 justify-items-start gap-2">
                <p className="wrap-anywhere">
                  {t("placeholderForm.clash", {
                    title: videoTitle(clash, preferEnglish),
                    time: inZone(
                      clash.available_at ?? clash.start_scheduled ?? start!
                    ),
                  })}
                </p>
                {isPlaceholderEntry(clash) && (
                  <Button
                    size="sm"
                    variant="outline"
                    nativeButton={false}
                    render={
                      <Link to={placeholderPath({ id: clash.id, token })} />
                    }
                  >
                    {t("placeholderForm.editClash")}
                  </Button>
                )}
              </div>
            </Callout>
          )}
          {draft.type !== "scheduled-yt-stream" && (
            <LengthField
              value={draft.minutes}
              onChange={(minutes) => update({ minutes })}
              error={issue("minutes")}
            />
          )}
        </Section>

        <Section title={t("placeholderForm.extras")}>
          <TextField
            id={`${id}-thumbnail`}
            label={t("placeholderForm.thumbnail")}
            hint={t("placeholderForm.thumbnailHint")}
            value={draft.thumbnail}
            onChange={(thumbnail) => update({ thumbnail })}
            type="url"
            inputMode="url"
            placeholder="https://pbs.twimg.com/…"
            error={issue("thumbnail")}
          />
          {access?.kind === "editor" && (
            <TextField
              id={`${id}-credit`}
              label={t("placeholderForm.credit")}
              hint={t("placeholderForm.creditHint")}
              value={credit}
              onChange={setCredit}
              error={
                touched && creditMissing
                  ? t("placeholderForm.errors.creditMissing")
                  : undefined
              }
            />
          )}
        </Section>
      </div>

      <aside className="grid gap-6 @4xl:sticky @4xl:top-[calc(var(--header-height)+env(safe-area-inset-top,0px)+1.5rem)]">
        <section
          className={cn(cardVariants({ radius: "3xl" }), "grid gap-4 p-4")}
        >
          <h2 className="text-sm font-semibold">
            {t("placeholderForm.preview")}
          </h2>
          <PreviewCard draft={draft} />
          <div className="grid gap-3 border-t pt-4">
            {start !== null && start - now > FEED_HORIZON_MS && (
              <p className="flex items-start gap-2 text-xs text-pretty text-muted-foreground">
                <ClockCountdownIcon className="mt-px size-4 shrink-0" />
                {t("placeholderForm.laterOnHome")}
              </p>
            )}
            <SaveProblem
              refusal={
                save.data?.kind === "refused" ? save.data.message : undefined
              }
              error={save.error}
              invited={!!token}
            />
            <Button
              type="submit"
              size="lg"
              disabled={!access || save.isPending}
            >
              {save.isPending && <Spinner />}
              {editing
                ? t("placeholderForm.save")
                : t("placeholderForm.create")}
            </Button>
            {existing?.type === "placeholder" && access?.kind === "editor" && (
              <DeletePlaceholder video={existing} onDeleted={onDone} />
            )}
          </div>
        </section>
        {draft.channel && query.data && (
          <ScheduleList
            videos={schedule}
            near={start ?? zonedTime(draft.day, 12 * 60, draft.timeZone)}
            timeZone={draft.timeZone}
            added={added}
            clashId={clash?.id}
            token={token}
          />
        )}
      </aside>
    </form>
  )
}

function CertaintyField({
  value,
  onChange,
}: {
  value: PlaceholderCertainty
  onChange: (value: PlaceholderCertainty) => void
}) {
  const { t } = useT()
  const id = useId()
  return (
    <Field>
      <FieldTitle id={id}>{t("placeholderForm.certainty")}</FieldTitle>
      <ToggleGroup
        variant="outline"
        spacing={0}
        className="w-full"
        aria-labelledby={id}
        value={[value]}
        onValueChange={([next]) => {
          if (next === "certain" || next === "likely") onChange(next)
        }}
      >
        <ToggleGroupItem value="certain" className="flex-1">
          {t("placeholderForm.certain")}
        </ToggleGroupItem>
        <ToggleGroupItem value="likely" className="flex-1">
          {t("placeholderForm.likely")}
        </ToggleGroupItem>
      </ToggleGroup>
      {value === "likely" && (
        <FieldDescription className="text-xs">
          {t("placeholderForm.likelyHint")}
        </FieldDescription>
      )}
    </Field>
  )
}

function SaveProblem({
  refusal,
  error,
  invited,
}: {
  refusal?: string
  error: Error | null
  invited: boolean
}) {
  const { t } = useT()
  if (refusal === undefined && !error) return null
  const status = error instanceof ApiError ? error.status : undefined
  const message =
    refusal ||
    (status === 400 && serverMessage(error!.message)) ||
    (status === 429
      ? t("component.apiError.rateLimited")
      : status === 401
        ? invited
          ? t("placeholderForm.inviteExpired")
          : t("placeholderForm.signedOut")
        : t("placeholderForm.errors.failed"))
  return (
    <p role="alert" className="text-sm wrap-anywhere text-destructive">
      {message}
    </p>
  )
}
