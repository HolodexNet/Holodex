import { useRef } from "react"
import { cn } from "cn"

import { VolumeSlider } from "@/components/common/volume-slider"
import {
  SpeakerHighIcon,
  SpeakerLowIcon,
  SpeakerSlashIcon,
} from "@/components/icons"
import { Button } from "@/components/ui/button"
import { useT } from "@/lib/i18n"
import { useMusicPlayer } from "@/stores/music-player"

export function VolumeControl({ className }: { className?: string }) {
  const { t } = useT()
  const volume = useMusicPlayer((s) => s.volume)
  const setVolume = useMusicPlayer((s) => s.setVolume)
  /** What unmuting goes back to. */
  const audible = useRef(volume || 80)
  const Icon = !volume
    ? SpeakerSlashIcon
    : volume < 50
      ? SpeakerLowIcon
      : SpeakerHighIcon
  const muteLabel = volume
    ? t("views.multiview.mute")
    : t("views.multiview.unmute")

  return (
    <div className={cn("flex items-center gap-1.5", className)}>
      <Button
        variant="ghost"
        size="icon-sm"
        className="text-muted-foreground"
        aria-label={muteLabel}
        title={muteLabel}
        onClick={() => {
          if (volume) audible.current = volume
          setVolume(volume ? 0 : audible.current)
        }}
      >
        <Icon className="size-4.5" />
      </Button>
      <VolumeSlider
        label={t("views.multiview.volume")}
        value={volume}
        onChange={setVolume}
        onCommit={(value) => {
          if (value) audible.current = value
        }}
        className="w-20 max-md:w-14"
      />
    </div>
  )
}
