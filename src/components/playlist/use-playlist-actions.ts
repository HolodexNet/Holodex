import { useNavigate } from "react-router"
import { toast } from "sonner"

import { useT } from "@/lib/i18n"
import { csvFileName, playlistCsv } from "@/lib/playlists/csv"
import { isSavable } from "@/lib/playlists/edits"
import { playVideos } from "@/lib/playlists/playback"
import {
  cachedPlaylist,
  editPlaylist,
  playlistOptions,
  playlistPath,
} from "@/lib/playlists/queries"
import { queryClient } from "@/lib/queries"
import type { Video } from "@/lib/types"
import { videoTitle } from "@/lib/video"
import { useSettings } from "@/stores/settings"

interface PlaylistRef {
  id: number
  name: string
}

const idsOf = (videos: readonly Video[]) => videos.map((video) => video.id)

function downloadCsv(name: string, text: string) {
  const url = URL.createObjectURL(
    new Blob([text], { type: "text/csv;charset=utf-8" })
  )
  const link = document.createElement("a")
  link.href = url
  link.download = csvFileName(name)
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** What can be done to a playlist from anywhere, with its toasts and undo. */
export function usePlaylistActions() {
  const { t, tc } = useT()
  const navigate = useNavigate()

  const viewAction = (id: number) => ({
    label: t("playlists.view"),
    onClick: () => void navigate(playlistPath(id)),
  })

  /** Runs with the full playlist, loading it first if need be. */
  const withPlaylist = async (
    id: number,
    run: (playlist: { id: number; name: string; videos: Video[] }) => void
  ) => {
    try {
      run(await queryClient.fetchQuery(playlistOptions(id)))
    } catch {
      toast.error(t("playlists.exportFailed"))
    }
  }

  return {
    /** Resolves to whether the videos ended up in the playlist. */
    async add({ id, name }: PlaylistRef, videos: readonly Video[]) {
      const savable = videos.filter(isSavable)
      if (!savable.length) {
        toast.info(t("playlists.placeholdersOnly"))
        return false
      }
      const added = await editPlaylist(id, { type: "add", videos: savable })
      if (!added) return false
      if (!added.length) {
        toast.info(tc("playlists.alreadyIn", savable.length, { name }), {
          action: viewAction(id),
        })
        return true
      }
      const duplicates = savable.length - added.length
      const placeholders = videos.length - savable.length
      const skipped = [
        duplicates && tc("playlists.duplicatesSkipped", duplicates),
        placeholders && tc("playlists.placeholdersSkipped", placeholders),
      ].filter(Boolean)
      toast.success(tc("playlists.added", added.length, { name }), {
        description: skipped.join(" ") || undefined,
        action: viewAction(id),
        cancel: {
          label: t("component.channelSocials.undo"),
          onClick: () => void editPlaylist(id, { type: "remove", ids: added }),
        },
      })
      return true
    },

    remove({ id, name }: PlaylistRef, videos: readonly Video[]) {
      const ids = new Set(idsOf(videos))
      const before = cachedPlaylist(id)?.videos
      const removed = before?.filter((video) => ids.has(video.id)) ?? videos
      void editPlaylist(id, { type: "remove", ids: [...ids] })
      toast.success(tc("playlists.removed", ids.size, { name }), {
        action: {
          label: t("component.channelSocials.undo"),
          onClick: () => {
            void editPlaylist(id, { type: "add", videos: removed })
            if (before)
              void editPlaylist(id, { type: "order", ids: idsOf(before) })
          },
        },
      })
    },

    sort(id: number, videos: readonly Video[]) {
      const before = cachedPlaylist(id)?.videos
      void editPlaylist(id, { type: "order", ids: idsOf(videos) })
      toast.success(t("playlists.sorted"), {
        action: before && {
          label: t("component.channelSocials.undo"),
          onClick: () =>
            void editPlaylist(id, { type: "order", ids: idsOf(before) }),
        },
      })
    },

    play: (id: number, options?: { shuffle: boolean }) =>
      withPlaylist(id, (playlist) =>
        playVideos(playlist.videos, { ...options, playlist })
      ),

    exportCsv: (id: number) =>
      withPlaylist(id, ({ name, videos }) => {
        const { useEnglishName } = useSettings.getState()
        downloadCsv(
          name,
          playlistCsv(videos, {
            origin: window.location.origin,
            title: (video) => videoTitle(video, useEnglishName),
          })
        )
      }),

    async copyLink(id: number) {
      try {
        await navigator.clipboard.writeText(
          `${window.location.origin}${playlistPath(id)}`
        )
        toast.success(t("playlists.linkCopied"))
      } catch {
        toast.error(t("component.videoCard.copyFailed"))
      }
    },
  }
}
