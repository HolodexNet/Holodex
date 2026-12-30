import type { Translator } from "@/lib/i18n"

export function smartErrorText(
  t: Translator["t"],
  error: string,
  limits: { minimum: number; maximum: number }
) {
  switch (error) {
    case "tooFew":
      return t("curation.smartErrors.tooFew", limits)
    case "tooMany":
      return t("curation.smartErrors.tooMany", limits)
    case "streamsOnly":
      return t("curation.smartErrors.streamsOnly")
    case "noPlaceholders":
      return t("curation.smartErrors.noPlaceholders")
    case "targetRequired":
      return t("curation.smartErrors.targetRequired")
    case "channelRequired":
      return t("curation.smartErrors.channelRequired")
    case "participantTypeUnknown":
      return t("curation.smartErrors.participantTypeUnknown")
    case "videoMissing":
      return t("curation.smartErrors.videoMissing")
    case "tooManyChanges":
      return t("curation.smartErrors.tooManyChanges")
    case "previewChanged":
      return t("curation.smartErrors.previewChanged")
    case "readFailed":
      return t("curation.smartErrors.readFailed")
    case "stopped":
      return t("curation.smartErrors.stopped")
    case "sessionChanged":
      return t("curation.smartErrors.sessionChanged")
    case "forbidden":
      return t("curation.smartErrors.forbidden")
    case "rateLimited":
      return t("curation.smartErrors.rateLimited")
    case "rejected":
      return t("curation.smartErrors.rejected")
    default:
      return t("curation.smartErrors.unknown")
  }
}
