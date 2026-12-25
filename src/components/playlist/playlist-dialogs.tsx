import { useState, type FormEvent } from "react"
import { useLocation, useNavigate } from "react-router"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Field, FieldError, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"
import { useT } from "@/lib/i18n"
import { isSavable } from "@/lib/playlists/edits"
import {
  createPlaylist,
  deletePlaylist,
  editPlaylist,
  playlistPath,
  useSavedPlaylists,
} from "@/lib/playlists/queries"
import type { Video } from "@/lib/types"
import { channelName } from "@/lib/video"
import {
  usePlaylistDialog,
  type PlaylistDialogRequest,
} from "@/stores/playlist-dialog"
import { useSettings } from "@/stores/settings"
import { usePlaylistActions } from "./use-playlist-actions"

type RequestOf<T extends PlaylistDialogRequest["type"]> = Extract<
  PlaylistDialogRequest,
  { type: T }
>

/** The channel, when every video comes from the same one. */
function sharedChannel(videos: readonly Video[], preferEnglish: boolean) {
  const channel = videos[0]?.channel
  return videos.length > 1 &&
    videos.every((video) => video.channel.id === channel.id)
    ? channelName(channel, preferEnglish)
    : ""
}

function NameDialog({
  request,
}: {
  request: RequestOf<"create"> | RequestOf<"rename">
}) {
  const { t, tc } = useT()
  const navigate = useNavigate()
  const close = usePlaylistDialog((s) => s.close)
  const preferEnglish = useSettings((s) => s.useEnglishName)
  const lists = useSavedPlaylists()
  const { add } = usePlaylistActions()
  const creating = request.type === "create"
  const [name, setName] = useState(() =>
    creating
      ? (request.name ?? sharedChannel(request.videos, preferEnglish))
      : request.playlist.name
  )
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)

  const trimmed = name.trim()
  const videos = creating ? request.videos.filter(isSavable) : []
  const placeholders = creating ? request.videos.length - videos.length : 0
  const namesake = lists.data?.find(
    (playlist) =>
      playlist.name.toLowerCase() === trimmed.toLowerCase() &&
      (creating || playlist.id !== request.playlist.id)
  )

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (!trimmed || busy) return
    if (!creating) {
      if (trimmed !== request.playlist.name)
        void editPlaylist(request.playlist.id, {
          type: "rename",
          name: trimmed,
        })
      close()
      return
    }
    setBusy(true)
    setFailed(false)
    try {
      const id = await createPlaylist(trimmed, videos)
      request.onCreated?.()
      close()
      const open = () => void navigate(playlistPath(id))
      if (videos.length)
        toast.success(t("playlists.created", { name: trimmed }), {
          action: { label: t("playlists.view"), onClick: open },
        })
      else open()
    } catch {
      setBusy(false)
      setFailed(true)
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && close()}>
      <DialogContent>
        <form className="grid gap-6" onSubmit={(event) => void submit(event)}>
          <DialogHeader>
            <DialogTitle>
              {t(
                creating
                  ? "component.playlist.menu.new-playlist"
                  : "component.playlist.menu.rename-playlist"
              )}
            </DialogTitle>
            {creating && request.videos.length > 0 && (
              <DialogDescription>
                {tc("playlists.withVideos", videos.length)}
                {placeholders > 0 &&
                  `. ${tc("playlists.placeholdersSkipped", placeholders)}`}
              </DialogDescription>
            )}
          </DialogHeader>
          <Field>
            <FieldLabel htmlFor="playlist-name">
              {t("playlists.name")}
            </FieldLabel>
            <Input
              id="playlist-name"
              autoFocus
              autoComplete="off"
              maxLength={100}
              value={name}
              onFocus={(event) => event.currentTarget.select()}
              onChange={(event) => setName(event.target.value)}
            />
            {namesake && !busy && (
              <p className="text-sm text-muted-foreground">
                {t("playlists.nameTaken")}{" "}
                {creating && videos.length > 0 && (
                  <button
                    type="button"
                    className="font-medium text-brand underline-offset-4 hover:underline"
                    onClick={() => {
                      close()
                      void add(namesake, request.videos).then(
                        (added) => added && request.onCreated?.()
                      )
                    }}
                  >
                    {t("playlists.addInstead")}
                  </button>
                )}
              </p>
            )}
            {failed && <FieldError>{t("playlists.createFailed")}</FieldError>}
          </Field>
          <DialogFooter>
            <DialogClose
              render={
                <Button type="button" variant="outline" disabled={busy} />
              }
            >
              {t("views.library.deleteConfirmationCancel")}
            </DialogClose>
            <Button type="submit" disabled={!trimmed || busy}>
              {busy && <Spinner />}
              {creating
                ? t("musicdex.library.create")
                : t("views.scriptEditor.menu.save")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function DeleteDialog({
  request: { playlist },
}: {
  request: RequestOf<"delete">
}) {
  const { t } = useT()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const close = usePlaylistDialog((s) => s.close)
  const [busy, setBusy] = useState(false)

  const confirm = async () => {
    setBusy(true)
    try {
      await deletePlaylist(playlist.id)
      if (pathname === playlistPath(playlist.id))
        void navigate("/playlist", { replace: true })
      toast.success(t("playlists.deleted", { name: playlist.name }))
      close()
    } catch {
      toast.error(t("playlists.deleteFailed"))
      setBusy(false)
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && close()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="pr-8 leading-snug wrap-anywhere">
            {t("playlists.deleteTitle", { name: playlist.name })}
          </DialogTitle>
          <DialogDescription>{t("playlists.deleteHint")}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose render={<Button variant="outline" disabled={busy} />}>
            {t("views.library.deleteConfirmationCancel")}
          </DialogClose>
          <Button
            variant="destructive"
            disabled={busy}
            onClick={() => void confirm()}
          >
            {busy && <Spinner />}
            {t("views.library.deleteConfirmationOK")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function PlaylistDialogs({
  request,
}: {
  request: PlaylistDialogRequest
}) {
  return request.type === "delete" ? (
    <DeleteDialog request={request} />
  ) : (
    <NameDialog request={request} />
  )
}
