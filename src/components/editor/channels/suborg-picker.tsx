import { useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { cn } from "cn"

import { editorApi, errorMessage } from "@/components/editor/client"
import { Button, buttonVariants } from "@/components/ui/button"
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
  ComboboxTrigger,
} from "@/components/ui/combobox"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import {
  groupNeighbors,
  joinSuborg,
  newGroupCode,
  splitSuborg,
  usualCode,
} from "@/lib/editor/channel-draft"
import type { Suborg, SuborgCode } from "@/lib/editor/types"

const CREATE = "\u0000create:"

function codeRange({ codes }: Suborg) {
  const first = codes[0].code
  const last = codes[codes.length - 1].code
  return first === last ? first : `${first}–${last}`
}

function memberCount({ count, inactive }: SuborgCode) {
  if (!inactive) return String(count)
  return inactive === count
    ? `${count} inactive`
    : `${count}, ${inactive} inactive`
}

function newGroupHint(groups: Suborg[], suborg: string) {
  const { after, before } = groupNeighbors(groups, suborg)
  const places = [
    after && `after “${after}”`,
    before && `before “${before}”`,
  ].filter(Boolean)
  return places.length
    ? `New group, listed ${places.join(" and ")}.`
    : "The first group in this organization."
}

/** One of an organization's groups or a new one, with the code that orders it. */
export function SuborgPicker({
  id,
  org,
  value,
  original,
  onChange,
}: {
  id: string
  org: string
  value: string | null
  /** The stored value, if it belongs to this org. */
  original: string | null
  onChange: (suborg: string | null) => void
}) {
  const suborgs = useQuery({
    queryKey: ["editor", "suborgs", org],
    queryFn: ({ signal }) => editorApi.suborgs(org, signal),
  })
  const [query, setQuery] = useState("")
  /** The code box's text while it is being edited. */
  const [typedCode, setTypedCode] = useState<string | null>(null)

  // A code without a name means the same as no group.
  const groups = (suborgs.data?.suborgs ?? []).filter((group) => group.group)
  const byName = new Map(groups.map((group) => [group.group, group]))
  const { code, name } = splitSuborg(value ?? "")
  const group = byName.get(name)
  const stored = splitSuborg(original ?? "")

  const typed = query.trim()
  const lower = typed.toLowerCase()
  const items = typed
    ? groups
        .map((group) => group.group)
        .filter((name) => name.toLowerCase().includes(lower))
    : ["", ...groups.map((group) => group.group)]
  if (typed && !groups.some((group) => group.group.toLowerCase() === lower))
    items.push(CREATE + typed)

  const pick = (next: string) => {
    const picked = byName.get(next)
    if (next === name) return
    // Going back to the channel's own group restores its own code.
    if (next === stored.name) onChange(original)
    else if (picked) onChange(joinSuborg(usualCode(picked), next))
    else if (next.startsWith(CREATE))
      onChange(joinSuborg(newGroupCode(groups), next.slice(CREATE.length)))
    else onChange(null)
  }

  if (suborgs.isPending) return <Skeleton className="h-9 rounded-4xl" />

  return (
    <div className="grid gap-2">
      <div className="flex gap-2">
        <Combobox
          items={items}
          filter={null}
          value={name}
          inputValue={query}
          onInputValueChange={setQuery}
          onValueChange={(next: string | null) => {
            if (next !== null) pick(next)
          }}
          onOpenChange={(open) => {
            if (!open) setQuery("")
          }}
          autoHighlight
        >
          <ComboboxTrigger
            id={id}
            className={cn(
              buttonVariants({ variant: "outline" }),
              "min-w-0 flex-1 justify-between font-normal"
            )}
          >
            <span className={cn("truncate", !name && "text-muted-foreground")}>
              {name || "No group"}
            </span>
          </ComboboxTrigger>
          <ComboboxContent className="min-w-72">
            <ComboboxInput
              showTrigger={false}
              maxLength={98}
              placeholder="Search or name a new group"
            />
            <ComboboxEmpty>No groups</ComboboxEmpty>
            <ComboboxList>
              {(item: string) => {
                const option = byName.get(item)
                return (
                  <ComboboxItem key={item} value={item}>
                    {option ? (
                      <>
                        <span className="w-10 shrink-0 font-mono text-xs whitespace-pre text-muted-foreground">
                          {codeRange(option)}
                        </span>
                        <span className="flex-1 truncate">{item}</span>
                        <span className="text-xs text-muted-foreground tabular-nums">
                          {option.count}
                        </span>
                      </>
                    ) : (
                      <span className="truncate">
                        {item
                          ? `Create group “${item.slice(CREATE.length)}”`
                          : "No group"}
                      </span>
                    )}
                  </ComboboxItem>
                )
              }}
            </ComboboxList>
          </ComboboxContent>
        </Combobox>
        {name && (
          <Input
            aria-label="Order code"
            title="Two characters that decide the order of the list"
            autoComplete="off"
            spellCheck={false}
            maxLength={2}
            className="w-14 shrink-0 text-center font-mono"
            value={typedCode ?? code}
            onChange={(event) => {
              setTypedCode(event.target.value)
              if (event.target.value.trim())
                onChange(joinSuborg(event.target.value, name))
            }}
            onBlur={() => setTypedCode(null)}
          />
        )}
      </div>

      {group && (group.codes.length > 1 || group.codes[0].code !== code) && (
        <div
          role="group"
          aria-label={`Codes used in ${name}`}
          className="flex flex-wrap gap-1.5"
        >
          {group.codes.map((used) => (
            <Button
              key={used.code}
              type="button"
              variant="outline"
              size="xs"
              aria-pressed={used.code === code}
              className="font-normal aria-pressed:border-primary aria-pressed:bg-primary/8"
              onClick={() => onChange(joinSuborg(used.code, name))}
            >
              <span className="font-mono whitespace-pre">{used.code}</span>
              <span className="text-muted-foreground">{memberCount(used)}</span>
            </Button>
          ))}
        </div>
      )}

      {suborgs.isError ? (
        <p role="alert" className="text-xs text-destructive">
          {errorMessage(suborgs.error)}
        </p>
      ) : (
        <p className="text-xs text-muted-foreground">
          {!name
            ? "Listed under “Other” on the site."
            : group
              ? "The code orders members within the group. The group itself is listed by its lowest code."
              : newGroupHint(groups, value ?? "")}
        </p>
      )}
    </div>
  )
}
