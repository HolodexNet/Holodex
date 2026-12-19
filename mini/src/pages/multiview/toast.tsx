import { useEffect, useState } from "preact/hooks"

interface ToastItem {
  id: number
  message: string
}

const DURATION_MS = 3500
const MAX_VISIBLE = 3

let items: ToastItem[] = []
let nextId = 1
const listeners = new Set<(items: ToastItem[]) => void>()

const emit = () => listeners.forEach((listener) => listener(items))

/** Shows a short message; callable from anywhere, no provider needed. */
export function toast(message: string) {
  const id = nextId++
  items = [...items.slice(-(MAX_VISIBLE - 1)), { id, message }]
  emit()
  setTimeout(() => {
    items = items.filter((item) => item.id !== id)
    emit()
  }, DURATION_MS)
}

export function Toaster() {
  const [current, setCurrent] = useState(items)
  useEffect(() => {
    listeners.add(setCurrent)
    setCurrent(items)
    return () => void listeners.delete(setCurrent)
  }, [])
  return (
    <div class="mv-toasts" role="status" aria-live="polite">
      {current.map((item) => (
        <div class="mv-toast" key={item.id}>
          {item.message}
        </div>
      ))}
    </div>
  )
}
