import { useEffect, useState } from "preact/hooks"

/** A pushState router: two pages do not need a library. */
const EVENT = "mini:navigate"

export function navigate(to: string, { replace = false } = {}) {
  if (to === location.pathname + location.search + location.hash) return
  history[replace ? "replaceState" : "pushState"](null, "", to)
  window.dispatchEvent(new Event(EVENT))
}

export interface Location {
  path: string
  search: URLSearchParams
}

const read = (): Location => ({
  path: location.pathname,
  search: new URLSearchParams(location.search),
})

export function useLocation(): Location {
  const [current, setCurrent] = useState(read)
  useEffect(() => {
    const update = () => setCurrent(read())
    window.addEventListener("popstate", update)
    window.addEventListener(EVENT, update)
    return () => {
      window.removeEventListener("popstate", update)
      window.removeEventListener(EVENT, update)
    }
  }, [])
  return current
}

/** Plain left clicks on internal links stay in the app; anything else is the browser's. */
export function onLinkClick(event: MouseEvent) {
  const anchor = (event.target as Element).closest?.("a")
  if (
    !anchor ||
    event.defaultPrevented ||
    event.button !== 0 ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey ||
    anchor.target ||
    anchor.hasAttribute("download") ||
    anchor.origin !== location.origin
  ) {
    return
  }
  event.preventDefault()
  navigate(anchor.pathname + anchor.search + anchor.hash)
}
