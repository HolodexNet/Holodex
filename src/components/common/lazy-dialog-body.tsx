import { Suspense, useEffect, useRef, type ReactNode } from "react"
import { cn } from "cn"

import { Spinner } from "@/components/ui/spinner"

const FOCUSABLE =
  ':is(input, textarea, button, a[href], [tabindex]):not(:disabled, [tabindex="-1"], [aria-hidden="true"])'

function Loading({ className }: { className: string }) {
  const ref = useRef<HTMLDivElement>(null)

  // Until the body loads, the dialog has only its close button to focus.
  useEffect(() => {
    const dialog = ref.current?.closest('[role="dialog"]')
    return () => {
      if (dialog?.querySelector('[data-slot="dialog-close"]:focus'))
        dialog.querySelector<HTMLElement>(FOCUSABLE)?.focus()
    }
  }, [])

  return (
    <div
      ref={ref}
      className={cn("flex items-center justify-center", className)}
    >
      <Spinner />
    </div>
  )
}

/** Goes inside DialogContent, so that the dialog opens before `children` load. */
export function LazyDialogBody({
  className = "h-40",
  children,
}: {
  /** Sizes the loading state. */
  className?: string
  children: ReactNode
}) {
  return (
    <Suspense fallback={<Loading className={className} />}>{children}</Suspense>
  )
}
