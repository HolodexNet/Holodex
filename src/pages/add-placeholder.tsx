import { useState } from "react"
import { Link, useLocation, useNavigate, useSearchParams } from "react-router"

import { ExternalLink, LINKS } from "@/components/common/external-link"
import { ErrorMessage, StateMessage } from "@/components/common/state-message"
import {
  CalendarPlusIcon,
  InfoIcon,
  LogoDiscordIcon,
  SignInIcon,
  WarningIcon,
} from "@/components/icons"
import { PageShell } from "@/components/layout/page-shell"
import {
  PlaceholderForm,
  type PlaceholderAccess,
} from "@/components/placeholder/placeholder-form"
import { Button } from "@/components/ui/button"
import { Callout } from "@/components/ui/callout"
import { Skeleton } from "@/components/ui/skeleton"
import { useDocumentTitle } from "@/hooks/use-document-title"
import { useNowMinutes } from "@/hooks/use-now"
import { ApiError } from "@/lib/api"
import { useChannel } from "@/lib/channel-queries"
import { useT } from "@/lib/i18n"
import { can } from "@/lib/permissions"
import {
  draftFromVideo,
  readInvite,
  zonedDay,
  type PlaceholderDraft,
  type PlaceholderInvite,
} from "@/lib/placeholder"
import { isPlaceholderEntry } from "@/lib/placeholder-entry"
import { useDiscordServerName, usePlaceholder } from "@/lib/placeholder-queries"
import { formatClock } from "@/lib/time"
import type { ChannelSummary } from "@/lib/types"
import { useAuth } from "@/stores/auth"

/** Schedules are nearly always announced in Japan time. */
const DEFAULT_ZONE = "Asia/Tokyo"

const newDraft = (
  now: number,
  channel: ChannelSummary | null
): PlaceholderDraft => ({
  channel,
  type: "scheduled-yt-stream",
  title: "",
  jpTitle: "",
  link: "",
  thumbnail: "",
  certainty: "certain",
  day: zonedDay(now, DEFAULT_ZONE),
  clock: "",
  timeZone: DEFAULT_ZONE,
  minutes: "60",
})

/**
 * `?id=` edits an entry and `?channel=` starts one for a channel. `?token=` is
 * the Discord bot's way in for people who aren't editors.
 */
export default function AddPlaceholderPage() {
  const { t } = useT()
  const [params] = useSearchParams()
  const now = useNowMinutes()
  const user = useAuth((s) => s.user)
  const id = params.get("id")
  const invite = readInvite(params.get("token"))

  const access: PlaceholderAccess | null =
    user && can(user, "placeholder.write")
      ? { kind: "editor", user }
      : invite && invite.expires > now
        ? { kind: "invite", invite }
        : null
  // Losing access later only stops saving; what was typed stays on screen.
  const [entered, setEntered] = useState(!!access)
  if (access && !entered) setEntered(true)

  const title = id ? t("placeholderForm.edit") : t("placeholderForm.create")
  useDocumentTitle(title)

  if (!entered) return <NoAccess expired={!!invite} />

  return (
    <PageShell width="6xl">
      <header className="mb-6 md:mb-8">
        <h1 className="text-2xl font-bold tracking-tight text-balance md:text-3xl">
          {title}
        </h1>
        <p className="mt-2 max-w-2xl text-pretty text-muted-foreground">
          {t("placeholderForm.intro")}
        </p>
      </header>
      {!access ? (
        <Callout tone="warning" role="alert" className="mb-6">
          <WarningIcon />
          <p className="min-w-0 flex-1">
            {invite
              ? t("placeholderForm.inviteExpired")
              : t("placeholderForm.signedOut")}
          </p>
        </Callout>
      ) : (
        access.kind === "invite" && <InviteNotice invite={access.invite} />
      )}
      <div className="@container">
        {id ? (
          <EditForm key={id} id={id} access={access} />
        ) : (
          <CreateForm
            key={params.get("channel")}
            channelId={params.get("channel") ?? ""}
            access={access}
          />
        )}
      </div>
    </PageShell>
  )
}

function CreateForm({
  channelId,
  access,
}: {
  channelId: string
  access: PlaceholderAccess | null
}) {
  const [openedAt] = useState(() => Date.now())
  const channel = useChannel(channelId)
  if (channelId && channel.isPending) return <FormSkeleton />
  return (
    <PlaceholderForm
      initial={newDraft(
        openedAt,
        channel.data?.type === "vtuber" ? channel.data : null
      )}
      access={access}
      onDone={() => {}}
    />
  )
}

function EditForm({
  id,
  access,
}: {
  id: string
  access: PlaceholderAccess | null
}) {
  const { t } = useT()
  const navigate = useNavigate()
  const { key } = useLocation()
  const query = usePlaceholder(id)

  if (query.isPending) return <FormSkeleton />
  const missing = query.error instanceof ApiError && query.error.status === 404
  if (missing || (query.data && !isPlaceholderEntry(query.data)))
    return (
      <StateMessage
        icon={<CalendarPlusIcon />}
        title={t("placeholderForm.notFound")}
        description={t("placeholderForm.notFoundHint")}
      >
        <Button
          nativeButton={false}
          variant="outline"
          render={<Link to="/add_placeholder" />}
        >
          {t("placeholderForm.create")}
        </Button>
      </StateMessage>
    )
  if (!query.data)
    return (
      <ErrorMessage error={query.error} onRetry={() => void query.refetch()} />
    )
  return (
    <PlaceholderForm
      initial={draftFromVideo(query.data, DEFAULT_ZONE)}
      existing={query.data}
      access={access}
      // "default" is the key of a page that was opened directly.
      onDone={() => void (key === "default" ? navigate("/") : navigate(-1))}
    />
  )
}

function InviteNotice({ invite }: { invite: PlaceholderInvite }) {
  const { t, lang } = useT()
  const server = useDiscordServerName(invite.link).data
  return (
    <Callout className="mb-6">
      <InfoIcon />
      <p className="min-w-0 flex-1">
        {server
          ? t("placeholderForm.invitedFrom", { user: invite.user, server })
          : t("placeholderForm.invited", { user: invite.user })}{" "}
        <span className="text-muted-foreground">
          {t("placeholderForm.inviteUntil", {
            time: formatClock(invite.expires, lang),
          })}
        </span>
      </p>
    </Callout>
  )
}

function NoAccess({ expired }: { expired: boolean }) {
  const { t } = useT()
  const loggedIn = useAuth((s) => !!s.user)
  return (
    <StateMessage
      icon={<CalendarPlusIcon />}
      title={
        expired
          ? t("placeholderForm.expiredTitle")
          : t("placeholderForm.editorsOnly")
      }
      description={
        expired
          ? t("placeholderForm.expiredHint")
          : t("placeholderForm.editorsOnlyHint")
      }
    >
      <div className="flex flex-wrap justify-center gap-2">
        {!loggedIn && (
          <Button nativeButton={false} render={<Link to="/login" />}>
            <SignInIcon data-icon="inline-start" />
            {t("component.mainNav.login")}
          </Button>
        )}
        <Button
          variant="outline"
          nativeButton={false}
          render={<ExternalLink href={LINKS.discord} />}
        >
          <LogoDiscordIcon data-icon="inline-start" />
          {t("about.contact.discord")}
        </Button>
      </div>
    </StateMessage>
  )
}

function FormSkeleton() {
  return (
    <div className="grid gap-6 @4xl:grid-cols-[minmax(0,1fr)_20rem]">
      <Skeleton className="h-160 rounded-3xl" />
      <Skeleton className="h-80 rounded-3xl" />
    </div>
  )
}
