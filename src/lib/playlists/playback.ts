import { toast } from "sonner"

import { getT } from "@/lib/i18n"
import type { Video } from "@/lib/types"
import { videoTitle, watchPath } from "@/lib/video"
import { videoSource } from "@/lib/video-source"
import { useMusicPlayer, type Track } from "@/stores/music-player"
import { useSettings } from "@/stores/settings"

/** Kept apart from Musicdex playlists, which share the player. */
export const playlistSourceId = (id: number) => `video-playlist:${id}`

/** The watch page of a video, carrying on through the playlist it is in. */
export const playlistWatchPath = (videoId: string, playlistId?: number) =>
  playlistId === undefined
    ? watchPath(videoId)
    : `${watchPath(videoId)}?playlist=${playlistId}`

/** The mini player only embeds YouTube, and has nothing to show before a start. */
export const canPlayVideo = (video: Video) =>
  videoSource(video).provider === "youtube" &&
  video.status !== "upcoming" &&
  video.status !== "missing"

const videoTrack = (video: Video, playlistId?: number): Track => ({
  id: video.id,
  video_id: video.id,
  channel_id: video.channel.id,
  channel: video.channel,
  name: videoTitle(video, useSettings.getState().useEnglishName),
  art: `https://i.ytimg.com/vi/${video.id}/mqdefault.jpg`,
  start: 0,
  end: 0,
  watchPath: playlistWatchPath(video.id, playlistId),
})

/** Queues videos in the mini player, leaving out the ones it cannot play. */
export function playVideos(
  videos: readonly Video[],
  {
    startId,
    shuffle = false,
    playlist,
  }: {
    startId?: string
    shuffle?: boolean
    playlist?: { id: number; name: string }
  } = {}
) {
  const { t, tc } = getT()
  const tracks = videos
    .filter(canPlayVideo)
    .map((video) => videoTrack(video, playlist?.id))
  if (!tracks.length) {
    toast.info(t("playlists.nothingToPlay"))
    return
  }
  useMusicPlayer.getState().playSongs(tracks, {
    index: shuffle
      ? Math.floor(Math.random() * tracks.length)
      : tracks.findIndex((track) => track.id === startId),
    shuffle,
    source: playlist && {
      id: playlistSourceId(playlist.id),
      title: playlist.name,
    },
  })
  const skipped = videos.length - tracks.length
  if (skipped && !startId) toast.info(tc("playlists.notPlayable", skipped))
}
