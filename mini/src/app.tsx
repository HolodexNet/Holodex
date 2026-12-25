import { useEffect } from "preact/hooks"
import { MaintenanceNotice } from "./components/notice.tsx"
import { navigate, onLinkClick, useLocation } from "./lib/router.ts"
import { HomePage } from "./pages/home.tsx"
import { MultiviewPage } from "./pages/multiview/index.tsx"

const YOUTUBE_ID = /^[\w-]{11}$/

/**
 * Routes: `/` home, `/multiview[/<layout>]`, and `/watch/<id>`, which becomes
 * a one-video multiview with its chat (the v4 permalink format).
 */
export function App() {
  const { path } = useLocation()
  const watchId = /^\/watch\/([\w-]{11})\/?$/.exec(path)?.[1]

  useEffect(() => {
    if (watchId && YOUTUBE_ID.test(watchId)) {
      navigate(`/multiview/${encodeURIComponent(`AAUY${watchId},UAEYchat`)}`, {
        replace: true,
      })
    } else if (!path.startsWith("/multiview") && path !== "/") {
      navigate("/", { replace: true })
    }
  }, [path, watchId])

  useEffect(() => {
    document.addEventListener("click", onLinkClick)
    return () => document.removeEventListener("click", onLinkClick)
  }, [])

  const multiview = /^\/multiview(?:\/(.*))?$/.exec(path)
  return (
    <>
      {multiview ? (
        <MultiviewPage
          layout={multiview[1] ? safeDecode(multiview[1]) : null}
        />
      ) : (
        <HomePage />
      )}
      <MaintenanceNotice />
    </>
  )
}

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}
