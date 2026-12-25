import { useRef, useState, type MouseEvent } from "react"

/**
 * The first right-click opens the video menu; with it open, a second one falls
 * through to the browser's own menu.
 */
export function useRightClickMenu() {
  const [open, setOpen] = useState(false)
  const rightClicked = useRef(false)

  const onContextMenu = (event: MouseEvent) => {
    if (event.ctrlKey || event.shiftKey) return
    if (rightClicked.current) {
      rightClicked.current = false
      return
    }
    rightClicked.current = true
    event.preventDefault()
    setOpen(true)
  }

  return { open, setOpen, onContextMenu }
}
