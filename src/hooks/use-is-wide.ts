import { useLayoutEffect, useState } from "react"

/**
 * Whether an element has at least this much width. Unlike a media query, this
 * accounts for the sidebar. Takes the node, as in `ref={setNode}`.
 */
export function useIsWide(node: HTMLElement | null, minWidth: number) {
  const [wide, setWide] = useState(() => window.innerWidth >= minWidth)

  useLayoutEffect(() => {
    if (!node) return
    const observer = new ResizeObserver(() =>
      setWide(node.clientWidth >= minWidth)
    )
    observer.observe(node)
    return () => observer.disconnect()
  }, [node, minWidth])

  return wide
}
