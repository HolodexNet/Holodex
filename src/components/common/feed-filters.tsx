import { useId, useState } from "react"

import { MultiCombobox } from "@/components/common/multi-combobox"
import { SwitchRow } from "@/components/common/switch-row"
import { useT } from "@/lib/i18n"
import { useTopics } from "@/lib/queries"
import { useSettings } from "@/stores/settings"

const prettyTopic = (id: string) => id.replace(/_/g, " ")

/**
 * What the Home and Favorites feeds leave out. Shared between the quick
 * filter popover on those pages and the Settings page.
 */
export function FeedFilters() {
  const { t } = useT()
  const topicsId = useId()
  const [wantTopics, setWantTopics] = useState(false)
  const topics = useTopics(wantTopics)

  const ignoredTopics = useSettings((s) => s.ignoredTopics)
  const hideCollabStreams = useSettings((s) => s.hideCollabStreams)
  const hidePlaceholder = useSettings((s) => s.hidePlaceholder)
  const hideMissing = useSettings((s) => s.hideMissing)
  const hide247 = useSettings((s) => s.hide247)
  const set = useSettings((s) => s.set)

  return (
    <div className="flex flex-col">
      <div className="flex flex-col gap-1.5 pb-2.5">
        <label htmlFor={topicsId} className="text-sm font-medium">
          {t("views.settings.ignoredTopicsLabel")}
        </label>
        <MultiCombobox
          id={topicsId}
          items={topics.data?.map((topic) => topic.id) ?? ignoredTopics}
          value={ignoredTopics}
          // Sorted so the same selection always produces the same setting.
          onChange={(next) => set("ignoredTopics", [...next].sort())}
          label={prettyTopic}
          placeholder={t("component.search.searchLabel")}
          onOpen={() => setWantTopics(true)}
        />
        <p className="text-[13px] text-muted-foreground">
          {t("views.settings.ignoredTopicsMsg")}
        </p>
      </div>
      <SwitchRow
        label={t("views.settings.hideCollabStreamsLabel")}
        description={t("views.settings.hideCollabStreamsMsg")}
        checked={hideCollabStreams}
        onChange={(v) => set("hideCollabStreams", v)}
      />
      <SwitchRow
        label={t("views.settings.hidePlaceholderStreams")}
        description={t("views.settings.hidePlaceholderStreamsMsg")}
        checked={hidePlaceholder}
        onChange={(v) => set("hidePlaceholder", v)}
      />
      <SwitchRow
        label={t("views.settings.hideMissingStreams")}
        description={t("views.settings.hideMissingStreamsMsg")}
        checked={hideMissing}
        onChange={(v) => set("hideMissing", v)}
      />
      <SwitchRow
        label={t("views.settings.hide247Streams")}
        description={t("views.settings.hide247StreamsMsg")}
        checked={hide247}
        onChange={(v) => set("hide247", v)}
      />
    </div>
  )
}
