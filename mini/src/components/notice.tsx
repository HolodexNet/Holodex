import { useEffect, useRef, useState } from "preact/hooks"
import { MAINTENANCE_END, formatWindow } from "../lib/maintenance.ts"
import "../styles/notice.css"

// Bumped per incident so visitors who dismissed an earlier notice see this one.
const STORAGE_KEY = "mini.notice.v3"
const SHOW_AGAIN_AFTER_MS = 24 * 60 * 60 * 1000

const listeners = new Set<() => void>()

/** Re-opens the dialog from any page. */
export function openNotice() {
  listeners.forEach((listener) => listener())
}

/** Storage can throw (private mode, blocked cookies): treat it as "never dismissed". */
function shouldShow(): boolean {
  try {
    const dismissedAt = Number(localStorage.getItem(STORAGE_KEY))
    return !(dismissedAt > 0) || Date.now() - dismissedAt > SHOW_AGAIN_AFTER_MS
  } catch {
    return true
  }
}

function remember() {
  try {
    localStorage.setItem(STORAGE_KEY, String(Date.now()))
  } catch {
    // Without storage the notice simply shows on every visit.
  }
}

const FOCUSABLE = "a[href], button:not([disabled])"

export function MaintenanceNotice() {
  const [open, setOpen] = useState(shouldShow)
  const dialog = useRef<HTMLDivElement>(null)
  const pressedBackdrop = useRef(false)
  // Only calls stable setters, so the effect below may close over it.
  const close = () => {
    remember()
    setOpen(false)
  }

  useEffect(() => {
    const show = () => setOpen(true)
    listeners.add(show)
    return () => void listeners.delete(show)
  }, [])

  useEffect(() => {
    if (!open) return
    const previous = document.activeElement as HTMLElement | null
    const { overflow } = document.body.style
    document.body.style.overflow = "hidden"
    dialog.current?.querySelector<HTMLElement>("button")?.focus()

    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault()
        event.stopPropagation()
        close()
      } else if (event.key === "Tab" && dialog.current) {
        // Keep focus inside; the page behind is inert to keyboard users.
        const items = [
          ...dialog.current.querySelectorAll<HTMLElement>(FOCUSABLE),
        ]
        const first = items[0]
        const last = items[items.length - 1]
        if (!dialog.current.contains(document.activeElement)) {
          event.preventDefault()
          first?.focus()
        } else if (event.shiftKey && document.activeElement === first) {
          event.preventDefault()
          last?.focus()
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault()
          first?.focus()
        }
      }
    }
    document.addEventListener("keydown", onKey, true)
    return () => {
      document.removeEventListener("keydown", onKey, true)
      document.body.style.overflow = overflow
      previous?.isConnected && previous.focus()
    }
  }, [open])

  if (!open) return null

  const showWindow = Date.now() < MAINTENANCE_END
  const dismiss = close
  return (
    <div
      class="notice-backdrop"
      onMouseDown={(event) => {
        pressedBackdrop.current = event.target === event.currentTarget
      }}
      onClick={(event) => {
        if (pressedBackdrop.current && event.target === event.currentTarget) {
          dismiss()
        }
        pressedBackdrop.current = false
      }}
    >
      <div
        ref={dialog}
        class="notice"
        role="dialog"
        aria-modal="true"
        aria-labelledby="notice-title"
        aria-describedby="notice-body"
      >
        <h2 id="notice-title" class="notice-title">
          Holodex is under maintenance
        </h2>
        <div id="notice-body" class="notice-body">
          <p>
            Holodex is down for database upgrades and maintenance.
            {showWindow &&
              ` This is expected to take about 4 hours: ${formatWindow()} (shown in your local time).`}{" "}
            While it's underway, this temporary page shows hololive streams that
            are live or coming up, plus multiview. Accounts, favorites,
            archives, clips, search, TLdex and everything else will return once
            maintenance is finished. Thanks for your patience!
          </p>
          <p lang="ja">
            現在、データベースのアップグレードおよびメンテナンスのため、Holodexは停止しています。
            {showWindow &&
              `所要時間は約4時間の見込みです（${formatWindow("ja-JP")}、お使いの現地時間で表示）。`}
            作業中は、この臨時ページでホロライブの配信中・配信予定の枠とマルチビューをご利用いただけます。アカウント、お気に入り、アーカイブ、切り抜き、検索、TLdexなどの機能はメンテナンス終了後に再開します。ご不便をおかけして申し訳ありません。
          </p>
        </div>
        <p class="notice-updates">
          <span>Updates:</span>
          <a href="https://twitter.com/holodex" target="_blank" rel="noopener">
            X (@holodex)
          </a>
          <a
            href="https://discord.gg/jctkgHBt4b"
            target="_blank"
            rel="noopener"
          >
            Discord
          </a>
        </p>
        <div class="notice-actions">
          <button type="button" class="notice-button" onClick={dismiss}>
            Got it
          </button>
        </div>
      </div>
    </div>
  )
}
