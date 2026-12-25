/** "unknown" is when this device could not reach the site at all. */
export type Reach = "up" | "down" | "unknown"

/**
 * Decides whether the backend is offline. Ordinary requests only raise the
 * question and the probe answers it, so that one broken route is not mistaken
 * for an outage, nor one cached answer for the end of it.
 */
export class BackendMonitor {
  offline = false
  private checkedAt = -Infinity
  private running: Promise<void> | null = null
  private timer: ReturnType<typeof setTimeout> | undefined
  private readonly options: {
    probe: () => Promise<Reach>
    onCheck: (offline: boolean, checkedAt: number) => void
    /** How often to look for the backend while it is offline. */
    intervalMs: number
    /** How long a failure must outlast to count, so a restart does not. */
    confirmMs: number
    /** Least time between checks that requests ask for. */
    cooldownMs: number
  }

  constructor(options: BackendMonitor["options"]) {
    this.options = options
  }

  /** Takes in how a request went. Only one that contradicts us is news. */
  observe(answered: boolean): void {
    if (answered === this.offline) this.recheck()
  }

  /** Checks, unless that was done only moments ago. */
  recheck(): void {
    if (Date.now() - this.checkedAt >= this.options.cooldownMs)
      void this.check()
  }

  check(): Promise<void> {
    this.running ??= this.run().finally(() => {
      this.running = null
    })
    return this.running
  }

  private async run(): Promise<void> {
    const { probe, onCheck, intervalMs, confirmMs } = this.options
    clearTimeout(this.timer)
    if (!this.offline)
      await new Promise((resolve) => setTimeout(resolve, confirmMs))
    const reach = await probe()
    if (reach !== "unknown") this.offline = reach === "down"
    this.checkedAt = Date.now()
    if (this.offline)
      this.timer = setTimeout(() => void this.check(), intervalMs)
    onCheck(this.offline, this.checkedAt)
  }
}
