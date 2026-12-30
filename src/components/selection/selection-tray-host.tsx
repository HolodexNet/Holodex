import { lazy, Suspense } from "react"

import { Spinner } from "@/components/ui/spinner"
import { useT } from "@/lib/i18n"
import { useSelection } from "@/stores/selection"

const SelectionTray = lazy(() =>
  import("./selection-tray").then((module) => ({
    default: module.SelectionTray,
  }))
)

export function SelectionTrayHost() {
  const { t } = useT()
  const selecting = useSelection((state) => state.selecting)
  if (!selecting) return null
  return (
    <>
      <div className="h-32" aria-hidden="true" />
      <div
        role="region"
        aria-label={t("selection.label")}
        className="fixed right-(--safe-right) bottom-[calc(var(--bottom-offset)+0.5rem)] left-(--safe-left) z-40 mx-3 flex max-w-3xl flex-wrap items-center justify-center gap-2 rounded-2xl border bg-popover p-3 text-popover-foreground shadow-xl md:bottom-[calc(var(--bottom-offset)+1.25rem)] md:mx-auto"
      >
        <Suspense
          fallback={
            <div className="flex h-8 items-center">
              <Spinner />
            </div>
          }
        >
          <SelectionTray />
        </Suspense>
      </div>
    </>
  )
}
