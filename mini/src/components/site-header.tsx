import { GridIcon, InfoIcon } from "./icons.tsx"
import { MAINTENANCE_END, formatLocal } from "../lib/maintenance.ts"
import { openNotice } from "./notice.tsx"

/** Header and the always-visible maintenance banner of the home page. */
export function SiteHeader({ current }: { current: "home" | "multiview" }) {
  const showWindow = Date.now() < MAINTENANCE_END

  return (
    <>
      <header class="site-header">
        <div class="site-header-inner">
          <a class="brand" href="/" aria-label="Holodex home">
            <img src="/logo.svg" alt="" width="28" height="28" />
            <span class="brand-name">Holodex</span>
            <span class="brand-tag">maintenance</span>
          </a>
          <nav class="site-nav" aria-label="Main">
            <a href="/" aria-current={current === "home" ? "page" : undefined}>
              Home
            </a>
            <a
              href="/multiview"
              aria-current={current === "multiview" ? "page" : undefined}
            >
              <GridIcon />
              Multiview
            </a>
          </nav>
          <button
            type="button"
            class="ghost-button"
            aria-label="Service notice"
            onClick={openNotice}
          >
            <InfoIcon />
            <span class="hide-narrow">Service notice</span>
          </button>
        </div>
      </header>
      <div class="site-banner">
        <p>
          Holodex is down for database maintenance
          {showWindow && ` (~4 hours, until ${formatLocal(MAINTENANCE_END)})`}.
          You're on a temporary page.
        </p>
        <button type="button" class="link-button" onClick={openNotice}>
          Details
        </button>
      </div>
    </>
  )
}
