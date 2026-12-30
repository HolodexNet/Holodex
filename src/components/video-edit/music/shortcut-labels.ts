import type { Translator } from "@/lib/i18n"
import type { SHORTCUT_GROUPS, SongShortcut } from "@/lib/video-edit/shortcuts"

export function shortcutGroupLabel(
  t: Translator["t"],
  group: (typeof SHORTCUT_GROUPS)[number]["id"]
) {
  switch (group) {
    case "playback":
      return t("videoEdit.keys.groups.playback")
    case "marking":
      return t("videoEdit.keys.groups.marking")
    case "list":
      return t("videoEdit.keys.groups.list")
  }
}

export function shortcutLabel(t: Translator["t"], shortcut: SongShortcut) {
  switch (shortcut) {
    case "toggle":
      return t("videoEdit.keys.toggle")
    case "back5":
      return t("videoEdit.keys.back5")
    case "forward5":
      return t("videoEdit.keys.forward5")
    case "back1":
      return t("videoEdit.keys.back1")
    case "forward1":
      return t("videoEdit.keys.forward1")
    case "back10":
      return t("videoEdit.keys.back10")
    case "forward10":
      return t("videoEdit.keys.forward10")
    case "nextHint":
      return t("videoEdit.keys.nextHint")
    case "markStart":
      return t("videoEdit.keys.markStart")
    case "markEnd":
      return t("videoEdit.keys.markEnd")
    case "hearStart":
      return t("videoEdit.keys.hearStart")
    case "hearEnd":
      return t("videoEdit.keys.hearEnd")
    case "startEarlier":
      return t("videoEdit.keys.startEarlier")
    case "startLater":
      return t("videoEdit.keys.startLater")
    case "endEarlier":
      return t("videoEdit.keys.endEarlier")
    case "endLater":
      return t("videoEdit.keys.endLater")
    case "previous":
      return t("videoEdit.keys.previous")
    case "next":
      return t("videoEdit.keys.next")
    case "confirm":
      return t("videoEdit.keys.confirm")
    case "cancel":
      return t("videoEdit.keys.cancel")
    case "remove":
      return t("videoEdit.keys.remove")
    case "search":
      return t("videoEdit.keys.search")
    case "undo":
      return t("videoEdit.keys.undo")
    case "redo":
      return t("videoEdit.keys.redo")
    case "save":
      return t("videoEdit.keys.save")
    case "help":
      return t("videoEdit.keys.help")
  }
}
