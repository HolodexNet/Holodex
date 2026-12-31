import { useEffect, useRef, useState } from "react"
import { matchPath, useLocation, type Location } from "react-router"
import type { QueryFilters } from "@tanstack/react-query"

import { ArrowDownIcon } from "@/components/icons"
import { Spinner } from "@/components/ui/spinner"
import { isMusicLocation } from "@/lib/music-route"
import { queryClient } from "@/lib/queries"
import { TAB_BY_HASH } from "./home-tabs-layout"

const THRESHOLD = 64

/** The sidebar and player also keep queries active. Only refresh the page's list. */
function pageQueries(location: Location): QueryFilters {
  const { pathname, hash } = location
  if (isMusicLocation(location)) {
    return {
      queryKey: ["musicdex"],
      predicate: ({ queryKey }) =>
        queryKey[1] !== "like-check" && queryKey[1] !== "suborgs",
    }
  }
  if (pathname === "/" || pathname === "/favorites") {
    const live = pathname === "/" ? "org" : "favorites"
    const tab = TAB_BY_HASH[hash]
    if (tab !== "archive" && tab !== "clips")
      return { queryKey: ["live", live] }
    return {
      predicate: ({ queryKey }) =>
        queryKey[0] === "videos" ||
        (queryKey[0] === "live" && queryKey[1] === live),
    }
  }
  if (pathname === "/search") {
    return {
      predicate: ({ queryKey }) =>
        queryKey[0] === "search" || queryKey[0] === "search-count",
    }
  }
  if (pathname === "/channel" || matchPath("/org/:org/channels", pathname))
    return { queryKey: ["channels"] }
  const channel = matchPath("/channel/:id/:tab?", pathname)
  if (channel && channel.params.tab !== "about") {
    return {
      predicate: ({ queryKey }) =>
        (queryKey[0] === "channel-videos" &&
          queryKey[1] === channel.params.id) ||
        (queryKey[0] === "live" && queryKey[1] === "org"),
    }
  }
  if (pathname === "/playlist") return { queryKey: ["saved-playlists"] }
  const playlist = matchPath("/playlist/:id", pathname)
  if (playlist)
    return { queryKey: ["saved-playlist", Number(playlist.params.id)] }
  return { predicate: () => false }
}

/** Leave nested scrollers, form controls and drag handles in charge of their touches. */
function canPull(event: TouchEvent, shell: HTMLElement) {
  if (event.touches.length !== 1 || window.scrollY > 0) return false
  for (const node of event.composedPath()) {
    if (node === shell) return true
    if (!(node instanceof HTMLElement)) continue
    if (node.matches("input, textarea, select, [contenteditable]")) return false
    const style = getComputedStyle(node)
    if (style.touchAction === "none" || style.touchAction === "pan-x")
      return false
    if (
      /(auto|scroll)/.test(style.overflowY) &&
      node.scrollHeight > node.clientHeight
    )
      return false
  }
  return false
}

/**
 * Keep window scrolling for sticky elements and history. Only a downward drag
 * starting at the top moves the content independently.
 */
export function PullToRefresh() {
  const location = useLocation()
  const indicator = useRef<HTMLDivElement>(null)
  const [refreshing, setRefreshing] = useState(false)

  useEffect(() => {
    const icon = indicator.current
    const page = icon?.parentElement
    if (!icon || !page) return
    const shell = page.closest<HTMLElement>("[data-standalone]")
    if (!shell) return
    const filters: QueryFilters = { type: "active", ...pageQueries(location) }
    let start: Touch | undefined
    let content: HTMLElement | undefined
    let hasList = false
    let armed = false
    let busy = false
    const listeners = new AbortController()

    const move = (distance: number, dragging: boolean) => {
      if (!content) return
      content.toggleAttribute("data-pulling", dragging)
      icon.toggleAttribute("data-pulling", dragging)
      content.style.setProperty("--pull-distance", `${distance}px`)
      const direction = content === page ? -1 : 1
      icon.style.translate = `-50% calc(-50% + ${(direction * distance) / 2}px)`
    }

    const reset = () => {
      start = undefined
      armed = false
      shell.removeEventListener("touchmove", onMove)
      if (!content) return
      content.removeAttribute("data-pulling")
      icon.removeAttribute("data-pulling")
      content.style.removeProperty("--pull-distance")
      icon.removeAttribute("data-armed")
      icon.style.opacity = ""
      icon.style.translate = ""
      content = undefined
    }

    const onMove = (event: TouchEvent) => {
      if (!start) return
      if (event.touches.length !== 1 || !event.cancelable || window.scrollY > 0)
        return reset()
      const touch = event.touches[0]
      const dy = touch.clientY - start.clientY
      const dx = Math.abs(touch.clientX - start.clientX)
      if (!content) {
        if (dy < 0 || dx > dy) return reset()
        // A pull on the header itself should never move the document.
        if (!page.contains(start.target as Node)) {
          event.preventDefault()
          return
        }
        if (dy < 5) return
        content = page.querySelector<HTMLElement>("[data-pull-content]") ?? page
        hasList = queryClient.getQueryCache().findAll(filters).length > 0
        // The home tabs stay above the moving feed.
        const top =
          content.offsetTop - parseFloat(getComputedStyle(content).top)
        icon.style.top = content === page ? "0px" : `${top}px`
      }
      event.preventDefault()
      // Increasing resistance as the finger gets farther from the top.
      const distance = 112 * (1 - Math.exp(-Math.max(0, dy) / 120))
      move(distance, true)
      armed = hasList && distance >= THRESHOLD
      icon.toggleAttribute("data-armed", armed)
      icon.style.opacity = hasList ? String(Math.min(1, distance / 40)) : "0"
    }

    const onStart = (event: TouchEvent) => {
      reset()
      const target = event.target
      if (busy || !(target instanceof Element)) return
      if (!page.contains(target) && !target.closest(".header-safe")) return
      if (!canPull(event, shell)) return
      start = event.touches[0]
      shell.addEventListener("touchmove", onMove, { passive: false })
    }

    const onEnd = async () => {
      if (!armed || !content || window.scrollY > 0) return reset()
      start = undefined
      busy = true
      setRefreshing(true)
      move(THRESHOLD, false)
      await queryClient.refetchQueries(filters, { cancelRefetch: false })
      if (listeners.signal.aborted) return
      reset()
      busy = false
      setRefreshing(false)
    }

    const options = { passive: true, signal: listeners.signal }
    shell.addEventListener("touchstart", onStart, options)
    shell.addEventListener("touchend", onEnd, options)
    shell.addEventListener("touchcancel", reset, options)
    return () => {
      listeners.abort()
      reset()
    }
  }, [location])

  return (
    <div
      ref={indicator}
      className="pointer-events-none absolute top-0 left-1/2 z-20 flex size-9 -translate-1/2 items-center justify-center rounded-full border bg-popover text-brand opacity-0 shadow-sm transition-[opacity,translate] duration-200 data-pulling:transition-none motion-reduce:transition-none"
    >
      {refreshing ? (
        <Spinner className="size-5" />
      ) : (
        <ArrowDownIcon
          aria-hidden
          className="size-5 in-data-armed:rotate-180"
        />
      )}
    </div>
  )
}
