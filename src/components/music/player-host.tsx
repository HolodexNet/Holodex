import { lazy, Suspense } from "react"
import { cn } from "cn"

import { Spinner } from "@/components/ui/spinner"
import { useLatched } from "@/hooks/use-latched"
import { useMusicPlayer } from "@/stores/music-player"
import { PLAYER_BAR_CLASS, PLAYER_BAR_SURFACE_CLASS } from "./player/bar-styles"

const MusicPlayer = lazy(() =>
  import("./player").then((module) => ({ default: module.MusicPlayer }))
)

export function MusicPlayerHost() {
  const opened = useLatched(useMusicPlayer((state) => !!state.current))
  if (!opened) return null
  return (
    <Suspense
      fallback={
        <div
          className={cn(
            "fixed inset-x-0 z-50 flex items-center justify-center",
            PLAYER_BAR_CLASS,
            PLAYER_BAR_SURFACE_CLASS
          )}
        >
          <Spinner />
        </div>
      }
    >
      <MusicPlayer />
    </Suspense>
  )
}
