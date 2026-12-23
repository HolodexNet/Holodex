import { QuestionIcon } from "@/components/icons"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"

export function HelpTip({
  label,
  children,
}: {
  label: string
  children: string
}) {
  return (
    <Tooltip>
      <TooltipTrigger
        type="button"
        aria-label={label}
        className="inline-flex size-6 shrink-0 items-center justify-center rounded-full text-muted-foreground focus-ring hover:bg-muted hover:text-foreground"
      >
        <QuestionIcon aria-hidden="true" className="size-4" />
      </TooltipTrigger>
      <TooltipContent>{children}</TooltipContent>
    </Tooltip>
  )
}
