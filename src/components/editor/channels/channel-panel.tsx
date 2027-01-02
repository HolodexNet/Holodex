import { useId, type ReactNode } from "react"
import { useMutation } from "@tanstack/react-query"
import { Link } from "react-router"
import { toast } from "sonner"
import { cn } from "cn"

import { ChannelAvatar } from "@/components/common/channel-avatar"
import { SimpleSelect } from "@/components/common/simple-select"
import { editorApi, errorMessage } from "@/components/editor/client"
import {
  ArrowSquareOutIcon,
  ArrowsClockwiseIcon,
  CopyIcon,
  LogoTwitchIcon,
  LogoTwitterIcon,
  LogoYoutubeIcon,
  WarningIcon,
} from "@/components/icons"
import { Button } from "@/components/ui/button"
import { Callout } from "@/components/ui/callout"
import { Input } from "@/components/ui/input"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group"
import { Spinner } from "@/components/ui/spinner"
import { Switch } from "@/components/ui/switch"
import {
  CHANNEL_LANGS,
  changedFields,
  channelTitle,
  fieldsOf,
  handleError,
  normalizeHandle,
  shortDate,
  splitSuborg,
  type ChannelDraft,
  type ChannelField,
} from "@/lib/editor/channel-draft"
import type { EditorChannel, OrgSummary } from "@/lib/editor/types"
import { formatCount } from "@/lib/time"

import { ExternalChannelList } from "./external-channels"
import { OrgPicker } from "./org-picker"
import { SuborgPicker } from "./suborg-picker"

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="grid gap-4 border-t px-5 py-5">
      <h3 className="text-sm font-semibold">{title}</h3>
      {children}
    </section>
  )
}

/** A labelled control that says what it held before, once it is edited. */
function ChangeField({
  label,
  htmlFor,
  was,
  onUndo,
  error,
  hint,
  children,
}: {
  label: string
  htmlFor?: string
  /** The stored value, spelled out; only given while the field differs. */
  was?: string
  onUndo: () => void
  error?: string | null
  hint?: ReactNode
  children: ReactNode
}) {
  return (
    <div className="grid gap-1.5">
      <div className="flex items-center gap-2 text-xs">
        <label htmlFor={htmlFor} className="font-medium text-muted-foreground">
          {label}
        </label>
        {was !== undefined && (
          <>
            <span
              aria-hidden="true"
              className="size-1.5 rounded-full bg-primary"
            />
            <span className="ml-auto min-w-0 truncate text-muted-foreground">
              was {was}
            </span>
            <button
              type="button"
              onClick={onUndo}
              aria-label={`Undo ${label.toLowerCase()} change`}
              className="shrink-0 rounded-sm font-medium text-brand focus-ring hover:underline"
            >
              Undo
            </button>
          </>
        )}
      </div>
      {children}
      {error ? (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      ) : (
        hint && <p className="text-xs text-muted-foreground">{hint}</p>
      )}
    </div>
  )
}

function Stat({
  label,
  value,
}: {
  label: string
  value: string | number | null
}) {
  return (
    <div className="bg-card px-2 py-2.5 text-center">
      <dd className="text-sm font-semibold tabular-nums">
        {value === null ? "—" : formatCount(value, "en")}
      </dd>
      <dt className="text-xs text-muted-foreground">{label}</dt>
    </div>
  )
}

function Header({ channel }: { channel: EditorChannel }) {
  const title = channelTitle(channel)
  const refresh = useMutation({
    mutationFn: () => editorApi.recrawlChannels([channel.id]),
    onSuccess: ({ results: [result] }) => {
      if (result?.status === "queued")
        toast.success(`${title} is queued to refresh from YouTube.`)
      else toast.error(result?.message ?? "Could not queue a refresh.")
    },
    onError: (error) => toast.error(errorMessage(error)),
  })
  const copy = () =>
    navigator.clipboard.writeText(channel.id).then(
      () => toast.success("Channel ID copied."),
      () => toast.error("Could not copy the ID.")
    )

  return (
    <header>
      <div className="aspect-6/1 w-full bg-muted">
        {channel.banner && (
          <img
            src={`${channel.banner.split("=")[0]}=w640`}
            alt=""
            referrerPolicy="no-referrer"
            className="size-full object-cover"
            onError={(event) => {
              event.currentTarget.style.visibility = "hidden"
            }}
          />
        )}
      </div>
      <div className="px-5 pb-4">
        <div className="-mt-7 flex items-end justify-between gap-3">
          <ChannelAvatar
            channel={{
              id: channel.id,
              name: title,
              photo: channel.photo ?? undefined,
            }}
            size={72}
            className="ring-4 ring-card"
          />
          <div className="flex gap-1">
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              aria-label="Refresh from YouTube"
              title="Refresh from YouTube"
              disabled={refresh.isPending}
              onClick={() => refresh.mutate()}
            >
              {refresh.isPending ? <Spinner /> : <ArrowsClockwiseIcon />}
            </Button>
            <Button
              variant="outline"
              size="icon-sm"
              aria-label="Open on YouTube"
              title="Open on YouTube"
              nativeButton={false}
              render={
                <a
                  href={`https://www.youtube.com/channel/${channel.id}`}
                  target="_blank"
                  rel="noopener noreferrer"
                />
              }
            >
              <LogoYoutubeIcon />
            </Button>
            <Button
              variant="outline"
              size="icon-sm"
              aria-label="Open on Holodex"
              title="Open on Holodex"
              nativeButton={false}
              render={<Link to={`/channel/${channel.id}`} target="_blank" />}
            >
              <ArrowSquareOutIcon />
            </Button>
          </div>
        </div>
        <h2 className="mt-3 text-lg leading-tight font-semibold wrap-break-word">
          {title}
        </h2>
        <p className="mt-0.5 text-sm wrap-break-word text-muted-foreground">
          {[
            channel.name !== title && channel.name,
            channel.yt_handle?.[0],
            channel.type === "subber" ? "Clipper" : "VTuber",
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
        <button
          type="button"
          onClick={() => void copy()}
          title="Copy channel ID"
          className="mt-1.5 inline-flex max-w-full items-center gap-1.5 rounded-sm font-mono text-xs text-muted-foreground focus-ring hover:text-foreground"
        >
          <span className="truncate">{channel.id}</span>
          <CopyIcon className="size-3 shrink-0" />
        </button>
        <dl className="mt-4 grid grid-cols-4 gap-px overflow-hidden rounded-xl border bg-border">
          <Stat label="Subscribers" value={channel.subscriber_count} />
          <Stat label="Videos" value={channel.video_count} />
          <Stat label="Clips" value={channel.clip_count} />
          <Stat label="Views" value={channel.view_count} />
        </dl>
      </div>
    </header>
  )
}

const HANDLE_LIMITS = { twitter: 50, twitch: 40 }
const langLabel = (value: string | null) =>
  CHANNEL_LANGS.find((lang) => lang.value === value)?.label ??
  value ??
  "not set"

export function ChannelPanel({
  channel,
  draft,
  orgs,
  saving,
  error,
  saveLabel,
  onChange,
  onUndo,
  onDiscard,
  onSave,
}: {
  channel: EditorChannel
  draft: ChannelDraft
  orgs: OrgSummary[]
  saving: boolean
  error: string | null
  saveLabel: string
  onChange: (change: ChannelDraft) => void
  onUndo: (field: ChannelField) => void
  onDiscard: () => void
  onSave: () => void
}) {
  const id = useId()
  const original = fieldsOf(channel)
  const value = { ...original, ...draft }
  const changed = new Set(changedFields(channel, draft))
  const errors = {
    twitter: changed.has("twitter")
      ? handleError(value.twitter, HANDLE_LIMITS.twitter)
      : null,
    twitch: changed.has("twitch")
      ? handleError(value.twitch, HANDLE_LIMITS.twitch)
      : null,
  }
  const invalid = Object.values(errors).some(Boolean)
  const isClipper = channel.type === "subber"

  const change = (field: ChannelField, was: string) => ({
    was: changed.has(field) ? was : undefined,
    onUndo: () => onUndo(field),
  })
  const suborgLabel = (suborg: string | null) => {
    const { code, name } = splitSuborg(suborg ?? "")
    return name ? `${code} · ${name}` : "no group"
  }

  const links = (
    [
      ["twitter", "x.com/", LogoTwitterIcon, "https://x.com/"],
      ["twitch", "twitch.tv/", LogoTwitchIcon, "https://www.twitch.tv/"],
    ] as const
  ).map(([field, prefix, Icon, base]) => (
    <ChangeField
      key={field}
      label={field === "twitter" ? "X (Twitter)" : "Twitch"}
      htmlFor={`${id}-${field}`}
      error={errors[field]}
      {...change(field, original[field] ?? "empty")}
    >
      <InputGroup>
        <InputGroupAddon>
          <Icon />
          <span className="font-normal">{prefix}</span>
        </InputGroupAddon>
        <InputGroupInput
          id={`${id}-${field}`}
          className="pl-0!"
          autoComplete="off"
          spellCheck={false}
          aria-invalid={!!errors[field]}
          value={value[field] ?? ""}
          onChange={(event) =>
            onChange({
              [field]: normalizeHandle(event.target.value) || null,
            })
          }
        />
        {value[field] && !errors[field] && (
          <InputGroupAddon align="inline-end">
            <a
              href={base + value[field]}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`Open the ${field} profile`}
              className="rounded-sm focus-ring hover:text-foreground"
            >
              <ArrowSquareOutIcon className="size-4" />
            </a>
          </InputGroupAddon>
        )}
      </InputGroup>
    </ChangeField>
  ))

  return (
    <form
      className="flex min-h-0 flex-1 flex-col"
      onSubmit={(event) => {
        event.preventDefault()
        if (changed.size && !invalid && !saving) onSave()
      }}
    >
      {/* Positioned, or visually hidden inputs overflow the card and scroll it away. */}
      <div className="relative min-h-0 flex-1 overflow-y-auto">
        <Header key={channel.id} channel={channel} />

        <Section title="Profile">
          <ChangeField
            label="English name"
            htmlFor={`${id}-name`}
            hint={
              channel.name
                ? `YouTube calls this channel “${channel.name}”.`
                : undefined
            }
            {...change("english_name", original.english_name ?? "empty")}
          >
            <Input
              id={`${id}-name`}
              autoComplete="off"
              maxLength={200}
              placeholder={channel.name ?? ""}
              value={value.english_name ?? ""}
              onChange={(event) =>
                onChange({ english_name: event.target.value || null })
              }
            />
          </ChangeField>
          <ChangeField
            label="Language"
            htmlFor={`${id}-lang`}
            {...change("lang", langLabel(original.lang))}
          >
            <SimpleSelect
              id={`${id}-lang`}
              className="w-full"
              value={value.lang ?? ""}
              onChange={(lang) => onChange({ lang: lang || null })}
              options={[
                { value: "", label: "Not set" },
                ...CHANNEL_LANGS,
                // Keep showing a stored code that is no longer offered.
                ...(original.lang &&
                !CHANNEL_LANGS.some((lang) => lang.value === original.lang)
                  ? [{ value: original.lang, label: original.lang }]
                  : []),
              ]}
            />
          </ChangeField>
          {isClipper && changed.has("lang") && (
            <Callout tone="warning">
              <WarningIcon />
              <p>
                Saving also moves every video from this clipper to the new
                language and queues it to be analyzed again.
              </p>
            </Callout>
          )}
        </Section>

        {!isClipper && (
          <Section title="Affiliation">
            <ChangeField
              label="Organization"
              htmlFor={`${id}-org`}
              {...change("org", original.org ?? "none")}
            >
              <OrgPicker
                id={`${id}-org`}
                className="w-full"
                orgs={orgs}
                value={value.org}
                emptyLabel="No organization"
                onChange={(org) => onChange({ org })}
              />
            </ChangeField>
            {value.org && (
              <ChangeField
                label="Group"
                htmlFor={`${id}-suborg`}
                {...change("suborg", suborgLabel(original.suborg))}
              >
                <SuborgPicker
                  key={`${channel.id}:${value.org}`}
                  id={`${id}-suborg`}
                  org={value.org}
                  value={value.suborg}
                  original={value.org === original.org ? original.suborg : null}
                  onChange={(suborg) => onChange({ suborg })}
                />
              </ChangeField>
            )}
          </Section>
        )}

        <Section title="Links">{links}</Section>

        {!isClipper && (
          <Section title="External channels">
            <ExternalChannelList key={channel.id} channel={channel} />
          </Section>
        )}

        <Section title="Status">
          <ChangeField
            label="Activity"
            {...change("inactive", original.inactive ? "inactive" : "active")}
          >
            <label className="flex cursor-pointer items-center gap-4 rounded-xl border p-3">
              <span className="flex-1">
                <span className="block text-sm font-medium">Inactive</span>
                <span className="block text-xs text-muted-foreground">
                  Holodex stops checking this channel for new videos.
                </span>
              </span>
              <Switch
                checked={value.inactive}
                onCheckedChange={(inactive) => onChange({ inactive })}
              />
            </label>
          </ChangeField>
          <p className="text-xs text-muted-foreground">
            Added {shortDate(channel.created_at)} · Updated{" "}
            {shortDate(channel.updated_at)}
          </p>
        </Section>
      </div>

      <footer className="border-t px-5 py-3">
        {error && (
          <p role="alert" className="mb-2 text-xs text-destructive">
            {error}
          </p>
        )}
        <div className="flex items-center gap-2">
          <p
            aria-live="polite"
            className={cn(
              "mr-auto text-xs",
              changed.size ? "font-medium" : "text-muted-foreground"
            )}
          >
            {changed.size === 0
              ? "No changes"
              : `${changed.size} unsaved ${changed.size === 1 ? "change" : "changes"}`}
          </p>
          <Button
            type="button"
            variant="ghost"
            disabled={!changed.size || saving}
            onClick={onDiscard}
          >
            Discard
          </Button>
          <Button
            type="submit"
            title="Ctrl+S / ⌘S"
            disabled={!changed.size || invalid || saving}
          >
            {saving && <Spinner />}
            {saveLabel}
          </Button>
        </div>
      </footer>
    </form>
  )
}
