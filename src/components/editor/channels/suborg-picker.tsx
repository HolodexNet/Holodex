import { useId, useState, type ReactNode } from "react"
import { useQuery } from "@tanstack/react-query"
import { cn } from "cn"

import { editorApi, errorMessage } from "@/components/editor/client"
import { CheckIcon } from "@/components/icons"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import {
  joinSuborg,
  nextSuborgOrder,
  splitSuborg,
} from "@/lib/editor/channel-draft"

function Option({
  name,
  checked,
  onSelect,
  order,
  orderTitle,
  count,
  children,
}: {
  name: string
  checked: boolean
  onSelect: () => void
  order?: ReactNode
  orderTitle?: string
  count?: number
  children: ReactNode
}) {
  return (
    <label className="flex cursor-pointer items-center gap-3 px-3 py-2 transition-colors hover:bg-muted/50 has-checked:bg-primary/8 has-focus-visible:bg-muted">
      <input
        type="radio"
        name={name}
        className="peer sr-only"
        checked={checked}
        onChange={onSelect}
      />
      <span
        title={orderTitle}
        className={cn(
          "w-11 shrink-0 font-mono text-xs text-muted-foreground",
          orderTitle && "text-amber-700 dark:text-amber-400"
        )}
      >
        {order}
      </span>
      <span className="min-w-0 flex-1 truncate">{children}</span>
      {count !== undefined && (
        <span className="text-xs text-muted-foreground tabular-nums">
          {count}
        </span>
      )}
      <CheckIcon className="size-4 text-brand opacity-0 peer-checked:opacity-100" />
    </label>
  )
}

/**
 * The groups an organization already has, in the order the site lists them,
 * or a new one. Key it by what it edits, so a discard clears the new-group form.
 */
export function SuborgPicker({
  org,
  value,
  original,
  onChange,
}: {
  org: string
  value: string | null
  /** The stored value, if it belongs to this org. */
  original: string | null
  onChange: (suborg: string | null) => void
}) {
  const name = useId()
  const query = useQuery({
    queryKey: ["editor", "suborgs", org],
    queryFn: ({ signal }) => editorApi.suborgs(org, signal),
  })
  const [form, setForm] = useState<{ order: string; name: string } | null>(null)
  const groups = query.data?.suborgs ?? []
  const current = value ? splitSuborg(value).name : null
  // A value no listed group accounts for is shown in the form, so it is visible.
  const unlisted =
    !!value &&
    !query.isPending &&
    !groups.some((group) => (group.group ?? "") === current)
  const custom = form ?? (unlisted ? splitSuborg(value) : null)

  const update = (next: { order: string; name: string }) => {
    setForm(next)
    onChange(joinSuborg(next.order, next.name))
  }
  const pick = (suborg: string | null) => {
    setForm(null)
    onChange(suborg)
  }

  if (query.isPending) return <Skeleton className="h-28" />

  return (
    <div className="grid gap-2">
      {query.isError && (
        <p className="text-xs text-destructive">{errorMessage(query.error)}</p>
      )}
      <div
        role="radiogroup"
        aria-label={`Group within ${org}`}
        className="max-h-60 divide-y overflow-y-auto rounded-xl border text-sm"
      >
        <Option
          name={name}
          checked={!custom && !value}
          onSelect={() => pick(null)}
          order="—"
        >
          <span className="text-muted-foreground">No group</span>
        </Option>
        {groups.map((group) => {
          const low = splitSuborg(group.min).order
          const high = splitSuborg(group.max).order
          const label = group.group ?? ""
          return (
            <Option
              key={group.max}
              name={name}
              checked={!custom && !!value && current === label}
              // Choosing the channel's own group again keeps its stored value.
              onSelect={() =>
                pick(
                  original && splitSuborg(original).name === label
                    ? original
                    : group.max
                )
              }
              order={low === high ? low : `${low}–${high}`}
              orderTitle={
                low === high
                  ? undefined
                  : "Members of this group use different ordering characters"
              }
              count={group.count}
            >
              {label || <span className="italic">{group.max}</span>}
            </Option>
          )
        })}
        <Option
          name={name}
          checked={!!custom}
          onSelect={() =>
            update({ order: nextSuborgOrder(groups), name: current ?? "" })
          }
          order="+"
        >
          New group or different order
        </Option>
      </div>
      {custom && (
        <div className="grid grid-cols-[4.5rem_1fr] gap-2">
          <Input
            aria-label="Order"
            title="Two characters that decide where the group is listed"
            placeholder="00"
            maxLength={2}
            className="text-center font-mono"
            value={custom.order}
            onChange={(event) =>
              update({ order: event.target.value, name: custom.name })
            }
          />
          <Input
            aria-label="Group name"
            placeholder="Group name"
            maxLength={98}
            autoFocus={form !== null && !custom.name}
            value={custom.name}
            onChange={(event) =>
              update({ order: custom.order, name: event.target.value })
            }
          />
        </div>
      )}
    </div>
  )
}
