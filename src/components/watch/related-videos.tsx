import { useMemo, useState, type ReactNode } from "react"
import { Link } from "react-router"

import { ListPlusIcon, SquaresFourIcon } from "@/components/icons"
import { PlaylistMenuItems } from "@/components/playlist/playlist-menu-items"
import { SelectionScope } from "@/components/selection/selection-scope"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { VideoCard } from "@/components/video/video-card"
import { useChannelVideos } from "@/lib/channel-queries"
import { useT } from "@/lib/i18n"
import { groupPath } from "@/lib/multiview/presets"
import { toMultiviewVideo } from "@/lib/multiview/stream"
import { isSavable } from "@/lib/playlists/edits"
import type { Video } from "@/lib/types"
import { channelName } from "@/lib/video"
import { relatedGroups, type Relation } from "@/lib/watch/related"
import { useSettings } from "@/stores/settings"
import { SectionHeading } from "./section-heading"

const LABELS: Record<Relation, string> = {
  simulcasts: "component.relatedVideo.simulcastsLabel",
  clips: "component.relatedVideo.clipsLabel",
  sources: "component.relatedVideo.sourcesLabel",
  same_source_clips: "component.relatedVideo.sameSourceClips",
  refers: "component.relatedVideo.refersLabel",
}

/** How many of a group show before asking for the rest. */
const FIRST = 6

export function RelatedVideos({ video }: { video: Video }) {
  const { t } = useT()
  const preferEnglish = useSettings((s) => s.useEnglishName)
  const clipLangs = useSettings((s) => s.clipLangs)
  const blocked = useSettings((s) => s.blockedChannels)
  const channelVideos = useChannelVideos(video.channel.id, "videos")

  const groups = useMemo(
    () =>
      relatedGroups(video, {
        clipLangs,
        blockedIds: new Set(blocked.map((channel) => channel.id)),
      }),
    [video, clipLangs, blocked]
  )
  const shown = new Set(
    groups.flatMap((group) => group.videos.map(({ id }) => id))
  )
  const more = (channelVideos.data?.pages[0] ?? [])
    .filter(
      ({ id, status }) =>
        id !== video.id && !shown.has(id) && status !== "missing"
    )
    .slice(0, FIRST)

  return (
    <>
      {groups.map(({ relation, videos }) => (
        <VideoGroup
          key={relation}
          scope={`watch:${video.id}:${relation}`}
          title={t(LABELS[relation])}
          count={videos.length}
          videos={videos}
        >
          {relation === "simulcasts" && (
            <OpenInMultiview videos={[video, ...videos]} />
          )}
        </VideoGroup>
      ))}
      {more.length > 0 && (
        <VideoGroup
          scope={`watch:${video.id}:channel`}
          title={t("views.watch.moreFrom", {
            name: channelName(video.channel, preferEnglish),
          })}
          videos={more}
        />
      )}
    </>
  )
}

function OpenInMultiview({ videos }: { videos: Video[] }) {
  const { t } = useT()
  const streams = videos.flatMap((video) => toMultiviewVideo(video) ?? [])
  const path = streams.length > 1 ? groupPath(streams) : null
  if (!path) return null
  const label = t("component.relatedVideo.simulcasts.linkToMultiview.tooltip")
  return (
    <Button
      variant="ghost"
      size="icon-sm"
      nativeButton={false}
      aria-label={label}
      title={label}
      render={<Link to={path} />}
    >
      <SquaresFourIcon />
    </Button>
  )
}

function VideoGroup({
  scope,
  title,
  count,
  videos,
  children,
}: {
  scope: string
  title: string
  count?: number
  videos: Video[]
  children?: ReactNode
}) {
  const { t } = useT()
  const [expanded, setExpanded] = useState(false)
  const shown = expanded ? videos : videos.slice(0, FIRST)
  const savable = videos.filter(isSavable)
  return (
    <section>
      <SectionHeading title={title} count={count}>
        {children}
        {count !== undefined && savable.length > 0 && (
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={t("musicdex.playlists.addToPlaylist")}
                  title={t("musicdex.playlists.addToPlaylist")}
                />
              }
            >
              <ListPlusIcon />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-60">
              <PlaylistMenuItems videos={savable} />
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </SectionHeading>
      <SelectionScope id={scope} videos={shown}>
        <div className="flex flex-col gap-3">
          {shown.map((video) => (
            <VideoCard key={video.id} video={video} variant="list" compact />
          ))}
        </div>
      </SelectionScope>
      {shown.length < videos.length && (
        <Button
          variant="ghost"
          size="sm"
          className="mt-2 w-full text-muted-foreground"
          onClick={() => setExpanded(true)}
        >
          {t("views.watch.showAll", { count: videos.length })}
        </Button>
      )}
    </section>
  )
}
