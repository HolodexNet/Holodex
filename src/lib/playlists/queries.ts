import { queryOptions, useQuery } from "@tanstack/react-query"
import { toast } from "sonner"
import { create } from "zustand"

import { api, ApiError } from "@/lib/api"
import { getT } from "@/lib/i18n"
import { queryClient } from "@/lib/queries"
import type { SavedPlaylist, SavedPlaylistSummary, Video } from "@/lib/types"
import { useAuth } from "@/stores/auth"
import { applyEdit, type PlaylistContent, type PlaylistEdit } from "./edits"
import { createPlaylistWriter, type PlaylistSaveStatus } from "./writer"

const LISTS = "saved-playlists"
const DETAIL = "saved-playlist"
const MEMBERSHIP = "saved-playlist-membership"

export const playlistPath = (id: number) => `/playlist/${id}`

export const usePlaylistStatus = create<
  Partial<Record<number, PlaylistSaveStatus>>
>(() => ({}))

const withEdit = (playlist: SavedPlaylist, edit: PlaylistEdit) => ({
  ...playlist,
  ...applyEdit(playlist, edit),
})

export const playlistOptions = (id: number) =>
  queryOptions({
    queryKey: [DETAIL, id],
    queryFn: async ({ signal }) =>
      // A refresh must not undo edits that are still on their way out.
      writer.pending(id).reduce(withEdit, await api.savedPlaylist(id, signal)),
  })

export const useSavedPlaylist = (id: number) => useQuery(playlistOptions(id))

/** The account's playlists, most recently changed first. */
export function useSavedPlaylists() {
  const userId = useAuth((s) => s.user?.id ?? null)
  return useQuery({
    queryKey: [LISTS, userId],
    queryFn: ({ signal }) => api.savedPlaylists(signal),
    enabled: userId !== null,
  })
}

const membershipKey = (userId: string | number | undefined, videoId = "") => [
  MEMBERSHIP,
  userId,
  videoId,
]

/** Ids of the account's playlists that hold a video. */
export function usePlaylistMembership(videoId: string | undefined) {
  const userId = useAuth((s) => s.user?.id)
  return useQuery({
    queryKey: membershipKey(userId, videoId),
    queryFn: async ({ signal }) =>
      (await api.playlistMembership(videoId!, signal))
        .filter((playlist) => playlist.contains)
        .map((playlist) => playlist.id),
    enabled: userId !== undefined && !!videoId,
  })
}

const refresh = (id: number) => {
  void queryClient.invalidateQueries({ queryKey: [LISTS] })
  void queryClient.invalidateQueries({ queryKey: [MEMBERSHIP] })
  void queryClient.invalidateQueries({ queryKey: playlistOptions(id).queryKey })
}

const warnUnsaved = (event: BeforeUnloadEvent) => event.preventDefault()

function setStatus(id: number, status: PlaylistSaveStatus | undefined) {
  usePlaylistStatus.setState({ [id]: status })
  if (Object.values(usePlaylistStatus.getState()).some(Boolean))
    window.addEventListener("beforeunload", warnUnsaved)
  else window.removeEventListener("beforeunload", warnUnsaved)

  const toastId = `playlist-save-${id}`
  if (status !== "failed") {
    toast.dismiss(toastId)
    return
  }
  const { t } = getT()
  toast.error(t("playlists.saveFailed", { name: playlistName(id) }), {
    id: toastId,
    duration: Infinity,
    action: {
      label: t("views.watch.chat.retryBtn"),
      onClick: () => writer.retry(id),
    },
    cancel: {
      label: t("views.multiview.edit.discard"),
      onClick: () => {
        writer.discard(id)
        refresh(id)
      },
    },
  })
}

const writer = createPlaylistWriter({
  load: (id) => api.savedPlaylist(id),
  save: (id, { name, videos }) =>
    api.savePlaylist({
      id,
      user_id: useAuth.getState().user?.id ?? "",
      name,
      video_ids: videos.map((video) => video.id),
    }),
  append: api.appendToPlaylist,
  onStatus: setStatus,
  onSaved: refresh,
})

useAuth.subscribe((session, previous) => {
  if (session.user?.id === previous.user?.id) return
  writer.discardAll()
  void queryClient.invalidateQueries({ queryKey: [DETAIL] })
})

const updateLists = (
  update: (lists: SavedPlaylistSummary[]) => SavedPlaylistSummary[]
) =>
  queryClient.setQueriesData<SavedPlaylistSummary[]>(
    { queryKey: [LISTS] },
    (lists) => lists && update(lists)
  )

/** The name and videos as last seen, if this playlist was opened before. */
export const cachedPlaylist = (id: number): PlaylistContent | undefined =>
  queryClient.getQueryData(playlistOptions(id).queryKey)

const playlistName = (id: number) =>
  cachedPlaylist(id)?.name ??
  queryClient
    .getQueriesData<SavedPlaylistSummary[]>({ queryKey: [LISTS] })
    .flatMap(([, lists]) => lists ?? [])
    .find((playlist) => playlist.id === id)?.name ??
  getT().t("component.mainNav.playlist")

/**
 * Shows the change right away and saves it in the background. Resolves with the
 * ids that were added or removed, or with null if the change was given up on.
 */
export function editPlaylist(id: number, edit: PlaylistEdit) {
  queryClient.setQueryData(
    playlistOptions(id).queryKey,
    (playlist) => playlist && withEdit(playlist, edit)
  )
  if (edit.type === "rename")
    updateLists((lists) =>
      lists.map((list) =>
        list.id === id ? { ...list, name: edit.name } : list
      )
    )
  if (edit.type === "add" || edit.type === "remove") {
    const userId = useAuth.getState().user?.id
    const changed =
      edit.type === "add" ? edit.videos.map((video) => video.id) : edit.ids
    for (const videoId of changed)
      queryClient.setQueryData<number[]>(
        membershipKey(userId, videoId),
        (ids) => {
          const others = ids?.filter((other) => other !== id)
          return others && edit.type === "add" ? [...others, id] : others
        }
      )
  }
  return writer.edit(id, edit)
}

export async function createPlaylist(name: string, videos: readonly Video[]) {
  const user = useAuth.getState().user
  if (!user) throw new ApiError(401, "Not logged in")
  const id = await api.savePlaylist({
    user_id: user.id,
    name,
    video_ids: videos.map((video) => video.id),
  })
  refresh(id)
  return id
}

export async function deletePlaylist(id: number) {
  await api.deletePlaylist(id)
  writer.discard(id)
  updateLists((lists) => lists.filter((list) => list.id !== id))
  void queryClient.invalidateQueries({ queryKey: [LISTS] })
  void queryClient.invalidateQueries({ queryKey: [MEMBERSHIP] })
  void queryClient.invalidateQueries({
    queryKey: playlistOptions(id).queryKey,
    refetchType: "none",
  })
}

export function useOwnsPlaylist(playlist: SavedPlaylist | undefined) {
  const userId = useAuth((s) => s.user?.id)
  return (
    !!playlist &&
    userId !== undefined &&
    String(playlist.user_id) === String(userId)
  )
}
