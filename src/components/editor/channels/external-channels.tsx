import { useId, useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { cn } from "cn"

import { ChannelAvatar } from "@/components/common/channel-avatar"
import { editorApi, errorMessage } from "@/components/editor/client"
import { ConfirmDialog } from "@/components/editor/confirm-dialog"
import {
  ArrowSquareOutIcon,
  DotsThreeIcon,
  EyeIcon,
  EyeSlashIcon,
  XIcon,
} from "@/components/icons"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import { lookupKey, parseChannelInput } from "@/lib/channel-request"
import { channelTitle } from "@/lib/editor/channel-draft"
import type {
  EditorChannel,
  ExternalChannel,
  ExternalChannels,
} from "@/lib/editor/types"

/** Some have dozens, mostly "- Topic" channels. */
const COLLAPSED = 5

const nameOf = (external: ExternalChannel) =>
  external.name ?? external.english_name ?? external.id
const videoCount = (count: number) =>
  `${count.toLocaleString("en")} ${count === 1 ? "video" : "videos"}`

function inputError(kind: ReturnType<typeof parseChannelInput>["kind"]) {
  switch (kind) {
    case "video":
      return "That link is a video. Paste its channel's link."
    case "vanity":
      return "This kind of link can't be looked up. Use the @handle or channel ID."
    case "invalid":
      return "That isn't a YouTube channel link."
    default:
      return null
  }
}

/** Unlike the rest of the panel, these changes are saved as they are made. */
export function ExternalChannelList({ channel }: { channel: EditorChannel }) {
  const id = useId()
  const queryClient = useQueryClient()
  const queryKey = ["editor", "externals", channel.id]
  const query = useQuery({
    queryKey,
    queryFn: ({ signal }) => editorApi.externals(channel.id, signal),
  })
  const [input, setInput] = useState("")
  const [expanded, setExpanded] = useState(false)
  const [unbinding, setUnbinding] = useState<ExternalChannel | null>(null)
  const title = channelTitle(channel)
  const store = ({ externals }: ExternalChannels) =>
    queryClient.setQueryData<ExternalChannels>(queryKey, { externals })

  const bind = useMutation({
    mutationFn: (key: string) => editorApi.bindExternal(channel.id, key),
    onSuccess: (result) => {
      store(result)
      setInput("")
      setExpanded(true)
      toast.success(
        `${result.bound.title} is bound to ${title}. Its videos are added when it is next crawled.`
      )
    },
  })
  const setInactive = useMutation({
    mutationFn: (external: ExternalChannel) =>
      editorApi.updateExternal(channel.id, external.id, {
        inactive: !external.inactive,
      }),
    onSuccess: store,
    onError: (error) => toast.error(errorMessage(error)),
  })
  const unbind = useMutation({
    mutationFn: (external: ExternalChannel) =>
      editorApi.unbindExternal(channel.id, external.id),
    onSuccess: (result, external) => {
      store(result)
      setUnbinding(null)
      toast.success(`${nameOf(external)} is no longer bound to ${title}.`)
    },
    onError: (error) => toast.error(errorMessage(error)),
  })

  const parsed = parseChannelInput(input)
  const key = lookupKey(parsed)
  const error =
    inputError(parsed.kind) ?? (bind.isError ? errorMessage(bind.error) : null)
  const submit = () => {
    if (key && !bind.isPending) bind.mutate(key)
  }

  const externals = query.data?.externals ?? []
  const shown = expanded ? externals : externals.slice(0, COLLAPSED)

  return (
    <div className="grid gap-3">
      <p className="-mt-2 text-xs text-muted-foreground">
        Other YouTube channels whose videos are listed under this VTuber.
        Changes here are saved right away.
      </p>

      {query.isPending ? (
        <Skeleton className="h-14" />
      ) : query.isError ? (
        <div className="flex items-center gap-3 text-xs">
          <p role="alert" className="flex-1 text-destructive">
            {errorMessage(query.error)}
          </p>
          <Button
            type="button"
            variant="outline"
            size="xs"
            onClick={() => void query.refetch()}
          >
            Retry
          </Button>
        </div>
      ) : (
        externals.length > 0 && (
          <ul className="divide-y rounded-xl border">
            {shown.map((external) => (
              <li
                key={external.id}
                className="flex items-center gap-3 py-2 pr-2 pl-3"
              >
                <ChannelAvatar
                  channel={{
                    id: external.id,
                    name: nameOf(external),
                    photo: external.photo ?? undefined,
                  }}
                  size={32}
                  className={cn(external.inactive && "grayscale")}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="truncate text-sm font-medium">
                      {nameOf(external)}
                    </span>
                    {external.inactive && (
                      <Badge variant="muted">Inactive</Badge>
                    )}
                  </div>
                  <p className="truncate text-xs text-muted-foreground">
                    {external.name
                      ? [videoCount(external.videos), external.yt_handle?.[0]]
                          .filter(Boolean)
                          .join(" · ")
                      : "Waiting to be crawled"}
                  </p>
                </div>
                <DropdownMenu>
                  <DropdownMenuTrigger
                    render={
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Actions for ${nameOf(external)}`}
                      />
                    }
                  >
                    <DotsThreeIcon />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-auto min-w-52">
                    <DropdownMenuItem
                      render={
                        <a
                          href={`https://www.youtube.com/channel/${external.id}`}
                          target="_blank"
                          rel="noopener noreferrer"
                        />
                      }
                    >
                      <ArrowSquareOutIcon />
                      Open on YouTube
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      disabled={setInactive.isPending}
                      onClick={() => setInactive.mutate(external)}
                    >
                      {external.inactive ? <EyeIcon /> : <EyeSlashIcon />}
                      {external.inactive ? "Mark active" : "Mark inactive"}
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      variant="destructive"
                      onClick={() => setUnbinding(external)}
                    >
                      <XIcon />
                      Unbind…
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </li>
            ))}
          </ul>
        )
      )}
      {externals.length > COLLAPSED && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="justify-self-start"
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? "Show fewer" : `Show all ${externals.length}`}
        </Button>
      )}

      <div className="grid gap-1.5">
        <label
          htmlFor={`${id}-bind`}
          className="text-xs font-medium text-muted-foreground"
        >
          Bind a channel
        </label>
        <div className="flex gap-2">
          <Input
            id={`${id}-bind`}
            autoComplete="off"
            spellCheck={false}
            placeholder="Link, @handle or channel ID"
            aria-invalid={!!error}
            value={input}
            onChange={(event) => {
              setInput(event.target.value)
              bind.reset()
            }}
            onKeyDown={(event) => {
              if (event.key !== "Enter") return
              // Not the panel's own Save.
              event.preventDefault()
              submit()
            }}
          />
          <Button
            type="button"
            variant="outline"
            disabled={!key || bind.isPending}
            onClick={submit}
          >
            {bind.isPending && <Spinner />}
            Bind
          </Button>
        </div>
        {error && (
          <p role="alert" className="text-xs text-destructive">
            {error}
          </p>
        )}
      </div>

      <ConfirmDialog
        open={!!unbinding}
        title={`Unbind ${unbinding ? nameOf(unbinding) : "channel"}?`}
        description={`Holodex stops adding its new videos to ${title}. ${
          unbinding?.videos
            ? `${videoCount(unbinding.videos)} already listed there will stay.`
            : "It has no videos listed there."
        }`}
        confirmLabel="Unbind"
        destructive
        busy={unbind.isPending}
        onClose={() => setUnbinding(null)}
        onConfirm={() => unbinding && unbind.mutate(unbinding)}
      />
    </div>
  )
}
