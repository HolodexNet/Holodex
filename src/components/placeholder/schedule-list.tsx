import { Link } from "react-router"
import { cn } from "cn"

import { PencilSimpleIcon } from "@/components/icons"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { cardVariants } from "@/components/ui/card"
import { useT } from "@/lib/i18n"
import { isPlaceholderEntry, placeholderPath } from "@/lib/placeholder-entry"
import { formatAbsoluteInTimeZones } from "@/lib/time"
import type { Video } from "@/lib/types"
import { videoTitle } from "@/lib/video"
import { useSettings } from "@/stores/settings"
import { TypeIcon } from "./type-picker"

const SHOWN = 4

const startOf = (video: Video) =>
  new Date(video.available_at ?? video.start_scheduled ?? 0).getTime()

/** What the channel already has around the time being picked. */
export function ScheduleList({
  videos,
  near,
  timeZone,
  added,
  clashId,
  token,
}: {
  videos: Video[]
  /** Epoch milliseconds. */
  near: number
  timeZone: string
  /** Ids of entries saved since the page was opened. */
  added: string[]
  clashId?: string
  token?: string
}) {
  const { t, lang } = useT()
  const preferEnglish = useSettings((s) => s.useEnglishName)
  const shown = [...videos]
    .sort((a, b) => Math.abs(startOf(a) - near) - Math.abs(startOf(b) - near))
    .slice(0, SHOWN)
    .sort((a, b) => startOf(a) - startOf(b))

  return (
    <section className={cn(cardVariants({ radius: "3xl" }), "p-4")}>
      <h2 className="flex items-center justify-between gap-2 text-sm font-semibold">
        {t("placeholderForm.scheduled")}
        {videos.length > 0 && (
          <Badge variant="muted" size="count">
            {videos.length}
          </Badge>
        )}
      </h2>
      {videos.length === 0 ? (
        <p className="mt-2 text-sm text-muted-foreground">
          {t("placeholderForm.scheduledNone")}
        </p>
      ) : (
        <ul className="mt-2 -mb-1">
          {shown.map((video) => (
            <li key={video.id} className="flex items-center gap-3 py-2">
              <span
                aria-hidden="true"
                className={cn(
                  "flex size-8 shrink-0 items-center justify-center rounded-lg [&_svg]:size-4",
                  video.id === clashId
                    ? "bg-amber-500/15 text-amber-600 dark:text-amber-400"
                    : "bg-muted text-muted-foreground"
                )}
              >
                <TypeIcon type={video.placeholderType} />
              </span>
              <div className="min-w-0 flex-1">
                <p
                  className="truncate text-sm"
                  title={videoTitle(video, preferEnglish)}
                >
                  {videoTitle(video, preferEnglish)}
                </p>
                <p className="truncate text-xs text-muted-foreground tabular-nums">
                  {added.includes(video.id) && (
                    <span className="font-medium text-brand">
                      {t("placeholderForm.justAdded")}
                      {" · "}
                    </span>
                  )}
                  {
                    formatAbsoluteInTimeZones(startOf(video), lang, [
                      timeZone,
                    ])[0]?.value
                  }
                </p>
              </div>
              {isPlaceholderEntry(video) && (
                <Button
                  variant="ghost"
                  size="icon-sm"
                  nativeButton={false}
                  title={t("placeholderForm.edit")}
                  aria-label={t("placeholderForm.edit")}
                  className="text-muted-foreground"
                  render={
                    <Link to={placeholderPath({ id: video.id, token })} />
                  }
                >
                  <PencilSimpleIcon />
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
