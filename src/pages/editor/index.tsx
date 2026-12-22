import { Suspense } from "react"
import { Link, Navigate, Route, Routes, useLocation } from "react-router"
import { cn } from "cn"

import { mocked } from "@/components/editor/client"
import { Spinner } from "@/components/ui/spinner"
import { useDocumentTitle } from "@/hooks/use-document-title"
import { NotFoundPage } from "@/pages/not-ready"
import { TOOLS } from "./tools"

/** The toolbox shell: the tools down the side, one of them filling the rest. */
export default function EditorApp() {
  const { pathname, search } = useLocation()
  const current = TOOLS.find((tool) => pathname === `/editor/${tool.path}`)
  useDocumentTitle(current ? `${current.label} · Editor` : "Editor Toolbox")
  const query = mocked ? "?mock=1" : ""

  return (
    <div className="flex w-full gap-6 px-4 pt-4 pb-16 md:px-6">
      <nav aria-label="Editor tools" className="w-36 shrink-0 xl:w-48">
        <ul className="sticky top-[calc(var(--header-height)+1rem)] grid gap-1">
          {TOOLS.map((tool) => (
            <li key={tool.id}>
              <Link
                to={`/editor/${tool.path}${query}`}
                aria-current={tool === current ? "page" : undefined}
                className={cn(
                  "flex gap-2.5 rounded-xl px-3 py-2 focus-ring",
                  tool === current ? "bg-muted" : "hover:bg-muted/50"
                )}
              >
                <tool.icon className="mt-0.5 size-4 shrink-0" />
                <span>
                  <span className="block text-sm font-medium">
                    {tool.label}
                  </span>
                  <span className="block text-xs text-muted-foreground max-xl:hidden">
                    {tool.description}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <div className="min-w-0 flex-1">
        <h1 className="sr-only">{current?.label ?? "Editor Toolbox"}</h1>
        <Suspense
          fallback={
            <div role="status" className="flex justify-center py-16">
              <Spinner />
            </div>
          }
        >
          <Routes>
            <Route
              index
              element={
                <Navigate to={`/editor/${TOOLS[0].path}${search}`} replace />
              }
            />
            {TOOLS.map((tool) => (
              <Route
                key={tool.id}
                path={tool.path}
                element={<tool.component />}
              />
            ))}
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </Suspense>
      </div>
    </div>
  )
}
