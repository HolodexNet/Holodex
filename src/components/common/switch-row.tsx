import { useId, type ReactNode } from "react"

import { Switch } from "@/components/ui/switch"

/** A labelled switch: the whole row toggles, the description explains. */
export function SwitchRow({
  label,
  description,
  checked,
  onChange,
  icon,
}: {
  label: string
  description?: string
  checked: boolean
  onChange: (checked: boolean) => void
  icon?: ReactNode
}) {
  const id = useId()
  return (
    <label
      htmlFor={id}
      className="flex cursor-pointer items-center gap-3 py-2.5 [&>svg]:size-5 [&>svg]:shrink-0 [&>svg]:text-muted-foreground"
    >
      {icon}
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium">{label}</span>
        {description && (
          <span
            data-slot="hint"
            className="block text-[13px] text-muted-foreground"
          >
            {description}
          </span>
        )}
      </span>
      <Switch id={id} checked={checked} onCheckedChange={onChange} />
    </label>
  )
}
