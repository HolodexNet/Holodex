import { useMemo, useState } from "react"
import { cn } from "cn"

import {
  ArrowDownIcon,
  ArrowUpIcon,
  MagnifyingGlassIcon,
} from "@/components/icons"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group"
import { useT } from "@/lib/i18n"
import { useOrgs } from "@/lib/queries"
import type { Org } from "@/lib/types"
import { useOrgStore } from "@/stores/org"
import {
  ALL_ORG,
  OrgIcon,
  orgShortName,
  type OrgDialogProps,
} from "./org-selector"

/** Picks an organization when given `onSelect`, else ticks sidebar ones. */
export function OrgDialog({ open, onOpenChange, onSelect }: OrgDialogProps) {
  const { t } = useT()
  const orgs = useOrgs()
  const currentOrg = useOrgStore((s) => s.currentOrg)
  const favorites = useOrgStore((s) => s.orgFavorites)
  const toggleFavorite = useOrgStore((s) => s.toggleFavorite)
  const moveFavorite = useOrgStore((s) => s.moveFavorite)
  const [search, setSearch] = useState("")

  // Checked organizations first, in the viewer's order; then everything else
  // in the directory's own order (largest first).
  const sorted = useMemo(() => {
    const all = [ALL_ORG, ...(orgs.data ?? [])]
    const byName = new Map(all.map((org) => [org.name, org]))
    const starred = favorites.map((fav) => byName.get(fav.name) ?? fav)
    const starredNames = new Set(favorites.map((fav) => fav.name))
    const rest = all.filter((org) => !starredNames.has(org.name))
    const needle = search.trim().toLowerCase()
    const matches = (org: Org) =>
      !needle ||
      org.name.toLowerCase().includes(needle) ||
      !!org.name_jp?.toLowerCase().includes(needle)
    return {
      starredNames,
      list: [...starred, ...rest].filter(matches),
    }
  }, [orgs.data, favorites, search])

  const pick = (org: Org) => {
    if (!onSelect) return toggleFavorite(org)
    onSelect({ ...org, short: orgShortName(org) })
    onOpenChange(false)
    setSearch("")
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[min(44rem,calc(100svh-2rem))] flex-col gap-4 p-4 sm:max-w-lg sm:p-5">
        <DialogHeader className="px-1">
          <DialogTitle>{t("views.channels.sortOptions.org")}</DialogTitle>
          {!onSelect && (
            <DialogDescription>
              {t("component.orgSelector.hint")}
            </DialogDescription>
          )}
        </DialogHeader>
        <InputGroup>
          <InputGroupAddon>
            <MagnifyingGlassIcon />
          </InputGroupAddon>
          <InputGroupInput
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t("component.search.searchLabel")}
            aria-label={t("component.search.searchLabel")}
          />
        </InputGroup>

        <ul className="-mx-1 min-h-40 flex-1 overflow-y-auto px-1">
          {sorted.list.map((org) => {
            const starred = sorted.starredNames.has(org.name)
            const index = favorites.findIndex((fav) => fav.name === org.name)
            return (
              <li
                key={org.name}
                className={cn(
                  "group/org flex items-center gap-1 rounded-xl pr-1 hover:bg-accent",
                  onSelect && org.name === currentOrg.name && "bg-accent"
                )}
              >
                {!onSelect && (
                  <Checkbox
                    checked={starred}
                    aria-label={t("component.orgSelector.show", [org.name])}
                    className="mx-2"
                    onCheckedChange={() => toggleFavorite(org)}
                  />
                )}
                <button
                  type="button"
                  className={cn(
                    "flex min-w-0 flex-1 items-center gap-3 py-1.5 text-left text-sm outline-none focus-visible:underline",
                    onSelect && "pl-2"
                  )}
                  onClick={() => pick(org)}
                >
                  <OrgIcon org={org} />
                  <span className="min-w-0 flex-1 truncate">
                    {org.name}
                    {org.name_jp && (
                      <span className="ml-2 text-xs text-muted-foreground">
                        {org.name_jp}
                      </span>
                    )}
                  </span>
                </button>
                {!onSelect && starred && !search && (
                  <>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      disabled={index <= 0}
                      aria-label={t("component.orgSelector.moveUp", [org.name])}
                      onClick={() => moveFavorite(org.name, -1)}
                    >
                      <ArrowUpIcon />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      disabled={index === favorites.length - 1}
                      aria-label={t("component.orgSelector.moveDown", [
                        org.name,
                      ])}
                      onClick={() => moveFavorite(org.name, 1)}
                    >
                      <ArrowDownIcon />
                    </Button>
                  </>
                )}
              </li>
            )
          })}
          {sorted.list.length === 0 && !orgs.isPending && (
            <li className="py-8 text-center text-sm text-muted-foreground">
              {t("component.orgSelector.noMatch")}
            </li>
          )}
        </ul>
      </DialogContent>
    </Dialog>
  )
}
