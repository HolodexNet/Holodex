import { lazy, Suspense, useState } from "react"
import { cn } from "cn"

import { CaretDownIcon, GlobeIcon } from "@/components/icons"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { Spinner } from "@/components/ui/spinner"
import { ALL_VTUBERS, ORGS_PREFIX } from "@/lib/consts"
import { useT } from "@/lib/i18n"
import { useOrgs } from "@/lib/queries"
import type { Org } from "@/lib/types"
import { useOrgStore } from "@/stores/org"
import { OrgDialog } from "./org-dialog"

const OrgPicker = lazy(() =>
  import("./org-picker").then((module) => ({ default: module.OrgPicker }))
)

export const ALL_ORG: Org = { name: ALL_VTUBERS, short: "Vtuber" }

export const orgShortName = (org: Org) =>
  ORGS_PREFIX[org.name] ?? org.short ?? org.name

export const orgIconSrc = (icon: string, size = 50) =>
  `/statics/channelImg/${icon}/${size}.png`

export function OrgIcon({
  org,
  size,
  className,
}: {
  org: Org
  size?: number
  className?: string
}) {
  const [failedIcon, setFailedIcon] = useState<string | null>(null)
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex size-7 shrink-0 items-center justify-center overflow-hidden rounded-full bg-muted text-[11px] font-medium text-muted-foreground",
        className
      )}
    >
      {org.name === ALL_VTUBERS ? (
        <GlobeIcon className="size-4" />
      ) : org.icon && org.icon !== failedIcon ? (
        <img
          src={orgIconSrc(org.icon, size)}
          alt=""
          loading="lazy"
          decoding="async"
          className="size-full object-cover"
          onError={() => setFailedIcon(org.icon!)}
        />
      ) : (
        org.name.slice(0, 1)
      )}
    </span>
  )
}

/** The current organization, with a popover to change it. */
export function OrgSelector({
  sidebar = false,
  onSelect,
}: {
  sidebar?: boolean
  onSelect?: (org: Org) => void
}) {
  const { t } = useT()
  const orgs = useOrgs()
  const currentOrg = useOrgStore((s) => s.currentOrg)
  const setCurrentOrg = useOrgStore((s) => s.setCurrentOrg)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [open, setOpen] = useState(false)
  // Prefer the feed's entry: a selection stored earlier may lack its icon.
  const selected =
    [ALL_ORG, ...(orgs.data ?? [])].find(
      (org) => org.name === currentOrg.name
    ) ?? currentOrg

  return (
    <>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger
          render={
            <button
              type="button"
              aria-label={t("component.orgSelector.change", [currentOrg.name])}
              title={t("component.orgSelector.change", [currentOrg.name])}
              className={cn(
                "group flex h-9 min-w-0 items-center rounded-lg border border-border bg-background/40 text-sm font-medium focus-ring outline-none hover:bg-foreground/5 aria-expanded:bg-foreground/5",
                // In the sidebar, match menu rows: 24px icon column at the
                // same inset (px-3 minus the 1px border) and gap-2.
                sidebar
                  ? "w-full gap-2 pr-3 pl-2.75 group-data-[collapsible=icon]:relative group-data-[collapsible=icon]:mx-auto group-data-[collapsible=icon]:h-9.5 group-data-[collapsible=icon]:w-8 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:overflow-hidden group-data-[collapsible=icon]:border-foreground/40 group-data-[collapsible=icon]:p-0 group-data-[collapsible=icon]:pb-1.5 group-data-[collapsible=icon]:hover:border-foreground/60"
                  : "max-w-44 gap-2 px-3"
              )}
            />
          }
        >
          <OrgIcon
            org={selected}
            className={sidebar ? "size-6 rounded-md text-xs" : "size-5"}
          />
          <span
            className={cn(
              "flex-1 truncate text-left",
              sidebar && "group-data-[collapsible=icon]:hidden"
            )}
          >
            {selected.name}
          </span>
          <span
            className={cn(
              "flex shrink-0 items-center justify-center text-muted-foreground",
              sidebar &&
                "group-data-[collapsible=icon]:absolute group-data-[collapsible=icon]:inset-x-0 group-data-[collapsible=icon]:bottom-0 group-data-[collapsible=icon]:h-1.5 group-data-[collapsible=icon]:bg-sidebar group-data-[collapsible=icon]:text-sidebar-foreground"
            )}
          >
            <CaretDownIcon
              className={cn(
                "size-3.5 shrink-0 transition-transform group-aria-expanded:rotate-180",
                sidebar &&
                  "group-data-[collapsible=icon]:size-2.5 group-data-[collapsible=icon]:stroke-current group-data-[collapsible=icon]:stroke-16"
              )}
            />
          </span>
        </PopoverTrigger>
        <PopoverContent
          align="start"
          className="w-[min(20rem,calc(100vw-1rem))] gap-0 overflow-hidden p-0"
        >
          <Suspense
            fallback={
              <div className="flex h-40 items-center justify-center">
                <Spinner />
              </div>
            }
          >
            <OrgPicker
              onSelect={(org) => {
                ;(onSelect ?? setCurrentOrg)(org)
                setOpen(false)
              }}
              onManage={() => {
                setOpen(false)
                setDialogOpen(true)
              }}
            />
          </Suspense>
        </PopoverContent>
      </Popover>

      <OrgDialog open={dialogOpen} onOpenChange={setDialogOpen} />
    </>
  )
}
