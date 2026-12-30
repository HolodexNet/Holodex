import { lazy, type ComponentType } from "react"

import { FlaskIcon, LightningIcon } from "@/components/icons"

export interface EditorTool {
  id: string
  /** Relative to `/editor`. */
  path: string
  label: string
  description: string
  icon: ComponentType<{ className?: string }>
  component: ComponentType
}

/** Drives both the routes and the side navigation; the first is the default. */
export const TOOLS: readonly EditorTool[] = [
  {
    id: "regex",
    path: "regex",
    label: "Regex Lab",
    description: "Test and save topic patterns",
    icon: FlaskIcon,
    component: lazy(() => import("./regex-lab")),
  },
  {
    id: "ops",
    path: "ops",
    label: "Quick Ops",
    description: "Refresh videos and channels, unset topics",
    icon: LightningIcon,
    component: lazy(() => import("./quick-ops")),
  },
]
