import { useState } from "react"
import { useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import { useT } from "@/lib/i18n"
import { musicApi } from "@/lib/musicdex/api"
import { useAuth } from "@/stores/auth"

export function useSongLike(songId: string, liked: boolean) {
  const { t } = useT()
  const loggedIn = useAuth((s) => !!s.jwt)
  const queryClient = useQueryClient()
  const [saving, setSaving] = useState(false)
  const toggleLike = async () => {
    if (!loggedIn) {
      toast.error(t("musicdex.songList.signInToLike"))
      return
    }
    setSaving(true)
    try {
      await musicApi.likeSong(songId, !liked)
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["musicdex", "liked"] }),
        queryClient.invalidateQueries({ queryKey: ["musicdex", "like-check"] }),
      ])
    } catch {
      toast.error(t("musicdex.songList.likeFailed"))
    } finally {
      setSaving(false)
    }
  }
  return { saving, toggleLike }
}
