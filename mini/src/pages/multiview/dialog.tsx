import type { ComponentChildren } from "preact"
import { useEffect, useRef } from "preact/hooks"
import { CloseIcon } from "./icons.tsx"

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

let nextId = 0

/**
 * A modal: Esc and the backdrop close it, focus moves in and is restored on
 * close, and Tab stays inside. Focus lands on `[data-autofocus]` if present.
 */
export function Dialog({
  title,
  onClose,
  wide = false,
  children,
}: {
  title: string
  onClose: () => void
  wide?: boolean
  children: ComponentChildren
}) {
  const panel = useRef<HTMLDivElement>(null)
  const titleId = useRef(`mv-dialog-${nextId++}`)
  const close = useRef(onClose)
  close.current = onClose

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null
    const root = panel.current!
    const first =
      root.querySelector<HTMLElement>("[data-autofocus]") ??
      root.querySelector<HTMLElement>(FOCUSABLE) ??
      root
    first.focus()

    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        // Before the page's own shortcuts, which must not also act on this Esc.
        event.stopPropagation()
        event.preventDefault()
        close.current()
      } else if (event.key === "Tab") {
        const items = [...root.querySelectorAll<HTMLElement>(FOCUSABLE)]
        if (!items.length) return event.preventDefault()
        const active = document.activeElement
        const firstItem = items[0]
        const lastItem = items[items.length - 1]
        if (!root.contains(active)) {
          event.preventDefault()
          firstItem.focus()
        } else if (event.shiftKey && active === firstItem) {
          event.preventDefault()
          lastItem.focus()
        } else if (!event.shiftKey && active === lastItem) {
          event.preventDefault()
          firstItem.focus()
        }
      }
    }
    window.addEventListener("keydown", onKey, true)
    return () => {
      window.removeEventListener("keydown", onKey, true)
      previous?.focus?.()
    }
  }, [])

  return (
    <div
      class="mv-backdrop"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div
        class={`mv-dialog${wide ? " is-wide" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId.current}
        tabIndex={-1}
        ref={panel}
      >
        <header class="mv-dialog-head">
          <h2 id={titleId.current}>{title}</h2>
          <button
            type="button"
            class="mv-btn mv-btn-icon"
            onClick={onClose}
            aria-label="Close"
            title="Close (Esc)"
          >
            <CloseIcon />
          </button>
        </header>
        {children}
      </div>
    </div>
  )
}
