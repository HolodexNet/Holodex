import { useState } from "react"

/**
 * True from the first time `value` is. Keeps something lazy mounted once it has
 * been shown, so that it can animate its own exit.
 */
export function useLatched(value: boolean) {
  const [latched, setLatched] = useState(value)
  if (value && !latched) setLatched(true)
  return latched
}
