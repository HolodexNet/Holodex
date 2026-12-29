import type { ComponentProps } from "react"

import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"

/** A labelled text box with a hint and an error under it. */
export function TextField({
  id,
  label,
  hint,
  value,
  onChange,
  error,
  ...props
}: Omit<ComponentProps<typeof Input>, "id" | "value" | "onChange"> & {
  id: string
  label: string
  hint?: string
  value: string
  onChange: (value: string) => void
  error?: string
}) {
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`]
    .filter(Boolean)
    .join(" ")
  return (
    <Field data-invalid={!!error || undefined}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Input
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        autoComplete="off"
        aria-invalid={!!error || undefined}
        aria-describedby={describedBy || undefined}
        {...props}
      />
      {hint && <FieldDescription id={`${id}-hint`}>{hint}</FieldDescription>}
      {error && <FieldError id={`${id}-error`}>{error}</FieldError>}
    </Field>
  )
}
