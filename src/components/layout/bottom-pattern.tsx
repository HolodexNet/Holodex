import { cn } from "cn"

import { LogoPattern } from "@/components/common/logo"

/**
 * The header's pattern, fading up from the bottom. The sidebar's and the page's
 * must share a left edge, bottom and height to line up.
 */
export function BottomPattern({ className }: { className?: string }) {
  return (
    <LogoPattern
      className={cn(
        "pointer-events-none h-[min(22rem,45svh)] w-full mask-t-from-0% opacity-12 dark:opacity-10",
        className
      )}
    />
  )
}
