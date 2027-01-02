import { cn } from "cn"

import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { useNowMinutes } from "@/hooks/use-now"
import { useT } from "@/lib/i18n"
import { formatAbsoluteInTimeZones, formatDistance } from "@/lib/time"
import type { Video } from "@/lib/types"
import { useSettings } from "@/stores/settings"

/** When a video airs or aired, with the user's chosen time zones on hover. */
export function VideoTime({
  video,
  compact = false,
}: {
  video: Video
  compact?: boolean
}) {
  const translator = useT()
  const { t, lang } = translator
  const now = useNowMinutes()
  const timestampTimeZones = useSettings((s) => s.timestampTimeZones)
  const isLive = video.status === "live"

  const time =
    video.status === "upcoming"
      ? formatDistance(
          video.start_scheduled ?? video.available_at,
          translator,
          now,
          { future: true, compact }
        )
      : isLive
        ? t("component.videoCard.liveNow")
        : formatDistance(video.available_at, translator, now)

  if (compact || !video.available_at) {
    return <time className={cn(isLive && "font-medium text-live")}>{time}</time>
  }

  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <time
            dateTime={new Date(video.available_at).toISOString()}
            tabIndex={0}
            className={cn(
              "rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
              isLive && "font-medium text-live"
            )}
          >
            {time}
          </time>
        }
      />
      <TooltipContent
        side="top"
        align="start"
        sideOffset={8}
        className="block max-w-[min(20rem,calc(100vw-1rem))] rounded-xl border border-border bg-popover px-3.5 py-1 text-left font-normal whitespace-normal text-popover-foreground shadow-lg *:aria-hidden:bg-popover"
      >
        <div className="divide-y divide-border">
          {formatAbsoluteInTimeZones(
            video.available_at,
            lang,
            timestampTimeZones
          ).map(({ timeZone, value }) => (
            <p
              key={timeZone}
              className="py-2 text-[13px] leading-snug font-medium wrap-break-word tabular-nums"
            >
              {value}
            </p>
          ))}
        </div>
      </TooltipContent>
    </Tooltip>
  )
}
