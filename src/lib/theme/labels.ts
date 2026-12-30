import type { Translator } from "../i18n.ts"
import type { ThemeGroup } from "./overrides.ts"
import type { ThemeOverrides } from "./palette.ts"

export function themeGroupLabel(t: Translator["t"], group: ThemeGroup) {
  switch (group) {
    case "surfaces":
      return t("views.settings.colorGroups.surfaces")
    case "text":
      return t("views.settings.colorGroups.text")
    case "brand":
      return t("views.settings.colorGroups.brand")
    case "onPrimary":
      return t("views.settings.colorGroups.onPrimary")
    case "secondary":
      return t("views.settings.colorGroups.secondary")
    case "borders":
      return t("views.settings.colorGroups.borders")
    case "status":
      return t("views.settings.colorGroups.status")
  }
}

export function themeColorLabel(
  t: Translator["t"],
  color: keyof ThemeOverrides
) {
  switch (color) {
    case "--complement":
      return t("views.settings.colors.complement")
    case "--background":
      return t("views.settings.colors.background")
    case "--card":
      return t("views.settings.colors.card")
    case "--popover":
      return t("views.settings.colors.popover")
    case "--header":
      return t("views.settings.colors.header")
    case "--secondary":
      return t("views.settings.colors.secondary")
    case "--muted":
      return t("views.settings.colors.muted")
    case "--accent":
      return t("views.settings.colors.accent")
    case "--foreground":
      return t("views.settings.colors.foreground")
    case "--card-foreground":
      return t("views.settings.colors.card-foreground")
    case "--popover-foreground":
      return t("views.settings.colors.popover-foreground")
    case "--primary-foreground":
      return t("views.settings.colors.primary-foreground")
    case "--secondary-foreground":
      return t("views.settings.colors.secondary-foreground")
    case "--muted-foreground":
      return t("views.settings.colors.muted-foreground")
    case "--accent-foreground":
      return t("views.settings.colors.accent-foreground")
    case "--brand":
      return t("views.settings.colors.brand")
    case "--complement-soft":
      return t("views.settings.colors.complement-soft")
    case "--border":
      return t("views.settings.colors.border")
    case "--input":
      return t("views.settings.colors.input")
    case "--ring":
      return t("views.settings.colors.ring")
    case "--destructive":
      return t("views.settings.colors.destructive")
    case "--live":
      return t("views.settings.colors.live")
    case "--sidebar":
      return t("views.settings.colors.sidebar")
    case "--sidebar-foreground":
      return t("views.settings.colors.sidebar-foreground")
    case "--sidebar-primary":
      return t("views.settings.colors.sidebar-primary")
    case "--sidebar-primary-foreground":
      return t("views.settings.colors.sidebar-primary-foreground")
    case "--sidebar-accent":
      return t("views.settings.colors.sidebar-accent")
    case "--sidebar-accent-foreground":
      return t("views.settings.colors.sidebar-accent-foreground")
    case "--sidebar-border":
      return t("views.settings.colors.sidebar-border")
    case "--sidebar-ring":
      return t("views.settings.colors.sidebar-ring")
  }
}
