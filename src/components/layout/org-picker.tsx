import { useMemo } from "react"

import { Button } from "@/components/ui/button"
import {
  Command,
  CommandEmpty,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command"
import { useT } from "@/lib/i18n"
import { useOrgs } from "@/lib/queries"
import type { Org } from "@/lib/types"
import { useOrgStore } from "@/stores/org"
import { ALL_ORG, OrgIcon, orgShortName } from "./org-selector"

/** Searches the full organization directory, checked organizations first. */
export function OrgPicker({
  onSelect,
  onManage,
}: {
  onSelect: (org: Org) => void
  onManage: () => void
}) {
  const { t } = useT()
  const orgs = useOrgs()
  const currentOrg = useOrgStore((s) => s.currentOrg)
  const favorites = useOrgStore((s) => s.orgFavorites)
  // Stored selections come from the feed where possible, which has their icons.
  const organizations = useMemo(() => {
    const byName = new Map(
      [ALL_ORG, ...(orgs.data ?? [])].map((org) => [org.name, org])
    )
    if (!byName.has(currentOrg.name)) byName.set(currentOrg.name, currentOrg)
    const starred = favorites.map((org) => byName.get(org.name) ?? org)
    const starredNames = new Set(favorites.map((org) => org.name))
    return [
      ...starred,
      ...[...byName.values()].filter((org) => !starredNames.has(org.name)),
    ]
  }, [orgs.data, favorites, currentOrg])

  return (
    <>
      <Command
        className="rounded-none"
        label={t("views.channels.sortOptions.org")}
        defaultValue={currentOrg.name}
      >
        <CommandInput
          autoFocus
          placeholder={t("component.orgSelector.search")}
          aria-label={t("component.orgSelector.search")}
        />
        <CommandList>
          <CommandEmpty>
            {t(
              orgs.isPending
                ? "component.orgSelector.loading"
                : "component.orgSelector.noMatch"
            )}
          </CommandEmpty>
          {organizations.map((org) => (
            <CommandItem
              key={org.name}
              value={org.name}
              keywords={[org.name_jp ?? "", orgShortName(org)]}
              data-checked={org.name === currentOrg.name}
              onSelect={() => onSelect({ ...org, short: orgShortName(org) })}
            >
              <OrgIcon org={org} />
              <span className="min-w-0 flex-1 truncate">{org.name}</span>
            </CommandItem>
          ))}
        </CommandList>
      </Command>
      <div className="border-t p-1">
        <Button
          variant="ghost"
          className="w-full justify-start rounded-xl text-xs text-brand"
          onClick={onManage}
        >
          {t("component.orgSelector.manage")}
        </Button>
        {orgs.isError && (
          <Button
            variant="ghost"
            className="w-full text-xs"
            onClick={() => void orgs.refetch()}
          >
            {t("component.apiError.retry")}
          </Button>
        )}
      </div>
    </>
  )
}
