import { lazy, Suspense } from "react"

import { Spinner } from "@/components/ui/spinner"
import { can } from "@/lib/permissions"
import { NotFoundPage } from "@/pages/not-ready"
import { useAuth } from "@/stores/auth"

const EditorApp = lazy(() => import("@/pages/editor"))

/**
 * Keeps the toolbox, and its bundle, away from everyone but curators. Only the
 * server's role check is security; this just hides what would not work.
 */
export function EditorGate() {
  const allowed = useAuth((s) => can(s.user, "toolbox.access"))
  if (!allowed) return <NotFoundPage />
  return (
    <Suspense
      fallback={
        <div role="status" className="flex justify-center py-16">
          <Spinner />
        </div>
      }
    >
      <EditorApp />
    </Suspense>
  )
}
