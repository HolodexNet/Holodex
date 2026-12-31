import { useState } from "react"
import { cn } from "cn"

import { buttonVariants } from "@/components/ui/button"
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
  ComboboxTrigger,
} from "@/components/ui/combobox"
import type { OrgSummary } from "@/lib/editor/types"

/** One organization, or none. */
export function OrgPicker({
  id,
  orgs,
  value,
  onChange,
  emptyLabel,
  className,
  "aria-label": ariaLabel,
}: {
  id?: string
  orgs: OrgSummary[]
  value: string | null
  onChange: (org: string | null) => void
  /** Names the choice of no organization. */
  emptyLabel: string
  className?: string
  "aria-label"?: string
}) {
  const [query, setQuery] = useState("")
  const lower = query.trim().toLowerCase()
  const counts = new Map(orgs.map((org) => [org.name, org.count]))
  // An empty string stands for "no organization", which only shows unsearched.
  const items = lower
    ? orgs
        .map((org) => org.name)
        .filter((name) => name.toLowerCase().includes(lower))
    : ["", ...orgs.map((org) => org.name)]

  return (
    <Combobox
      items={items}
      filter={null}
      value={value ?? ""}
      inputValue={query}
      onInputValueChange={setQuery}
      onValueChange={(next: string | null) => {
        if (next !== null) onChange(next || null)
      }}
      onOpenChange={(open) => {
        if (!open) setQuery("")
      }}
      autoHighlight
    >
      <ComboboxTrigger
        id={id}
        aria-label={ariaLabel}
        className={cn(
          buttonVariants({ variant: "outline" }),
          "justify-between font-normal",
          className
        )}
      >
        <span className={cn("truncate", !value && "text-muted-foreground")}>
          {value || emptyLabel}
        </span>
      </ComboboxTrigger>
      <ComboboxContent className="min-w-64">
        <ComboboxInput showTrigger={false} placeholder="Search organizations" />
        <ComboboxEmpty>No organization by that name</ComboboxEmpty>
        <ComboboxList>
          {(name: string) => (
            <ComboboxItem key={name} value={name}>
              <span className="flex-1 truncate">{name || emptyLabel}</span>
              {name && (
                <span className="text-xs text-muted-foreground tabular-nums">
                  {counts.get(name)}
                </span>
              )}
            </ComboboxItem>
          )}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  )
}
