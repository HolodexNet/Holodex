import { useId, useState, type ReactNode } from "react"
import { cn } from "cn"

import {
  StarIcon,
  CaretLeftIcon,
  CaretRightIcon,
  CheckCircleIcon,
  ClockCountdownIcon,
  EyeSlashIcon,
  PlayIcon,
  ProhibitIcon,
  RowsIcon,
  ShieldCheckIcon,
  SlidersHorizontalIcon,
  SubtitlesIcon,
  TextTIcon,
  TranslateIcon,
} from "@/components/icons"
import { SimpleSelect } from "@/components/common/simple-select"
import { SwitchRow } from "@/components/common/switch-row"
import { Button } from "@/components/ui/button"
import { cardVariants } from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { EmptyNote } from "@/components/ui/empty"
import { TL_LANGS } from "@/lib/consts"
import { useT } from "@/lib/i18n"
import { parseMessage, shouldShowLive } from "@/lib/tldex/messages"
import { useSettings } from "@/stores/settings"
import { useTldex } from "@/stores/tldex"
import { MessageRow } from "./message-row"

const TL_LANG_OPTIONS = TL_LANGS.map((l) => ({ value: l.value, label: l.text }))

export function TlSettingsDialog({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const { t } = useT()
  const [showBlocked, setShowBlocked] = useState(false)

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        onOpenChange(next)
        if (!next) setShowBlocked(false)
      }}
    >
      <DialogContent className="h-[min(42rem,calc(100dvh-2rem))] grid-cols-[minmax(0,1fr)] grid-rows-[auto_auto_minmax(0,1fr)] gap-0 overflow-hidden p-0 md:max-w-3xl md:grid-cols-[20rem_minmax(0,1fr)] md:grid-rows-[auto_minmax(0,1fr)]">
        <DialogHeader className="h-16 flex-row items-center gap-1 pr-14 pl-5 md:col-start-2">
          {showBlocked && (
            <Button
              variant="ghost"
              size="icon-sm"
              autoFocus
              title={t("views.multiview.tlBack")}
              aria-label={t("views.multiview.tlBack")}
              className="-ml-2"
              onClick={() => setShowBlocked(false)}
            >
              <CaretLeftIcon />
            </Button>
          )}
          <DialogTitle>
            {showBlocked
              ? t("views.channels.tabs.Blocked")
              : t("views.watch.chat.TLSettingsTitle")}
          </DialogTitle>
        </DialogHeader>
        <Preview />
        <div className="flex flex-col gap-3 overflow-y-auto overscroll-contain px-4 pt-4 pb-5 md:col-start-2 md:pt-0">
          {showBlocked ? (
            <BlockedList />
          ) : (
            <SettingsForm onShowBlocked={() => setShowBlocked(true)} />
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}

function SettingsForm({ onShowBlocked }: { onShowBlocked: () => void }) {
  const { t } = useT()
  const langId = useId()
  const settings = useTldex()
  const { set } = settings
  const liveTlLang = useSettings((s) => s.liveTlLang)
  const setSetting = useSettings((s) => s.set)

  return (
    <>
      <Group>
        <div className="flex items-center gap-3 py-2">
          <TranslateIcon className="size-5 shrink-0 text-muted-foreground" />
          <label htmlFor={langId} className="min-w-0 flex-1 font-medium">
            {t("views.watch.uploadPanel.tlLang")}
          </label>
          <SimpleSelect
            id={langId}
            className="w-40 shrink-0 sm:w-48"
            value={liveTlLang}
            onChange={(value) => setSetting("liveTlLang", value)}
            options={TL_LANG_OPTIONS}
          />
        </div>
      </Group>

      <Group>
        <SwitchRow
          icon={<CheckCircleIcon />}
          label={t("views.watch.chat.showVerifiedMessages")}
          checked={settings.showVerified}
          onChange={(v) => set("showVerified", v)}
        />
        <SwitchRow
          icon={<ShieldCheckIcon />}
          label={t("views.watch.chat.showModeratorMessages")}
          checked={settings.showModerator}
          onChange={(v) => set("showModerator", v)}
        />
        <SwitchRow
          icon={<StarIcon />}
          label={t("views.watch.chat.showVtuberMessages")}
          checked={settings.showVtuber}
          onChange={(v) => set("showVtuber", v)}
        />
        <div>
          <button
            type="button"
            className="-mx-2 flex w-[calc(100%+1rem)] cursor-pointer items-center gap-3 rounded-lg px-2 py-2.5 text-left focus-ring transition-colors hover:bg-muted"
            onClick={onShowBlocked}
          >
            <ProhibitIcon className="size-5 shrink-0 text-muted-foreground" />
            <span className="min-w-0 flex-1 font-medium">
              {t("views.multiview.tlEditBlocked")}
            </span>
            {settings.blocked.length > 0 && (
              <span className="text-muted-foreground tabular-nums">
                {settings.blocked.length}
              </span>
            )}
            <CaretRightIcon className="size-4 shrink-0 text-muted-foreground" />
          </button>
        </div>
      </Group>

      <Group>
        <SliderRow
          icon={<TextTIcon />}
          label={t("views.watch.chat.tlFontSize")}
          display={`${settings.fontSize} px`}
          value={settings.fontSize}
          min={8}
          max={48}
          onChange={(v) => set("fontSize", v)}
        />
        <SwitchRow
          icon={<ClockCountdownIcon />}
          label={t("views.watch.chat.showLocalTime")}
          checked={settings.showLocalTime}
          onChange={(v) => set("showLocalTime", v)}
        />
        <SwitchRow
          icon={<SubtitlesIcon />}
          label={t("views.watch.chat.showSubtitle")}
          checked={settings.showSubtitle}
          onChange={(v) => set("showSubtitle", v)}
        />
        <SwitchRow
          icon={<EyeSlashIcon />}
          label={t("views.watch.chat.hideSpoiler")}
          description={t("views.watch.chat.hideSpoilerDesc")}
          checked={settings.hideSpoiler}
          onChange={(v) => set("hideSpoiler", v)}
        />
      </Group>

      <Group>
        <SwitchRow
          icon={<RowsIcon />}
          label={t("views.watch.chat.StickBottomSettingLabel")}
          description={t("views.watch.chat.StickBottomSettingsDesc")}
          checked={settings.stickBottom}
          onChange={(v) => set("stickBottom", v)}
        />
        <SliderRow
          icon={<SlidersHorizontalIcon />}
          label={t("views.watch.chat.tlWindowSize")}
          display={
            settings.windowSize > 0
              ? `${settings.windowSize}%`
              : t("views.multiview.chatTarget.auto")
          }
          value={settings.windowSize}
          min={0}
          max={100}
          step={5}
          onChange={(v) => set("windowSize", v)}
        />
      </Group>
    </>
  )
}

function BlockedList() {
  const { t } = useT()
  const blocked = useTldex((s) => s.blocked)
  const toggleBlocked = useTldex((s) => s.toggleBlocked)

  if (!blocked.length)
    return <EmptyNote>{t("views.multiview.tlNothingBlocked")}</EmptyNote>
  return (
    <Group>
      {blocked.map((name) => (
        <div key={name} className="flex items-center gap-3 py-2">
          <span className="min-w-0 flex-1 truncate">{name}</span>
          <Button
            size="sm"
            variant="outline"
            onClick={() => toggleBlocked(name)}
          >
            {t("views.multiview.tlUnblock")}
          </Button>
        </div>
      ))}
    </Group>
  )
}

function Group({ children }: { children: ReactNode }) {
  return (
    <div className={cn(cardVariants(), "shrink-0 divide-y px-4 py-1")}>
      {children}
    </div>
  )
}

function SliderRow({
  icon,
  label,
  display,
  value,
  min,
  max,
  step = 1,
  onChange,
}: {
  icon: ReactNode
  label: string
  /** The value as the reader should see it. */
  display: string
  value: number
  min: number
  max: number
  step?: number
  onChange: (value: number) => void
}) {
  const id = useId()
  return (
    <div className="flex gap-3 py-2.5 [&>svg]:size-5 [&>svg]:shrink-0 [&>svg]:text-muted-foreground">
      {icon}
      <div className="min-w-0 flex-1">
        <div className="flex justify-between gap-3">
          <label htmlFor={id} className="min-w-0 font-medium">
            {label}
          </label>
          <output
            htmlFor={id}
            className="shrink-0 text-muted-foreground tabular-nums"
          >
            {display}
          </output>
        </div>
        <input
          id={id}
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          aria-valuetext={display}
          className="mt-1 block h-6 w-full cursor-pointer accent-primary"
          onChange={(event) => onChange(Number(event.target.value))}
        />
      </div>
    </div>
  )
}

const PREVIEW_START = new Date(2026, 0, 1, 20).getTime()
const NOBODY: ReadonlySet<string> = new Set()
const CHAT_WIDTHS = ["w-3/5", "w-4/5", "w-2/5", "w-3/4", "w-1/2", "w-2/3"]
const CHAT_LINES = Array.from(
  { length: 18 },
  (_, index) => CHAT_WIDTHS[index % CHAT_WIDTHS.length]
)

/** A mock video and chat that follow the settings as they change. */
function Preview() {
  const { t } = useT()
  const settings = useTldex()
  const lang = useSettings((s) => s.liveTlLang)

  const translation = t("views.watch.chat.tlPreview.translation")
  const messages = [
    { name: "TL-san", message: translation, is_tl: true },
    {
      name: "Dex Records",
      message: t("views.watch.chat.tlPreview.verified"),
      is_verified: true,
    },
    {
      name: "Mod-san",
      message: t("views.watch.chat.tlPreview.moderator"),
      is_moderator: true,
    },
    {
      name: "Dex-chan",
      message: t("views.watch.chat.tlPreview.vtuber"),
      is_vtuber: true,
    },
  ].map((message, index) =>
    parseMessage(
      { ...message, timestamp: PREVIEW_START + 754_000 + index * 9_000 },
      PREVIEW_START
    )
  )

  const tlHeight =
    settings.windowSize > 0 ? `${settings.windowSize}%` : "min(13.5rem, 70%)"
  const chatHeight = `calc(100% - ${tlHeight})`

  return (
    <div
      inert
      className="flex border-y bg-muted/50 p-4 select-none md:col-start-1 md:row-span-2 md:row-start-1 md:border-y-0 md:border-r"
    >
      <div className="flex h-52 min-w-0 flex-1 flex-col overflow-hidden rounded-2xl border bg-card md:h-auto">
        <div className="relative hidden aspect-video shrink-0 items-center justify-center bg-neutral-700 md:flex">
          <PlayIcon className="size-10 text-white/30" />
          <p
            className={cn(
              "absolute inset-x-3 bottom-3 text-center text-white transition-opacity",
              !settings.showSubtitle && "opacity-0"
            )}
          >
            <span className="bg-black/75 box-decoration-clone px-2">
              {translation}
            </span>
          </p>
        </div>
        <div className="relative min-h-0 flex-1 overflow-hidden">
          <div
            className="absolute inset-x-0 flex flex-col justify-end gap-3 overflow-hidden px-3 transition-[top,height] duration-200 motion-reduce:transition-none"
            style={{
              top: settings.stickBottom ? "0%" : tlHeight,
              height: chatHeight,
            }}
          >
            {CHAT_LINES.map((width, index) => (
              <div
                key={index}
                className="flex shrink-0 items-center gap-2 last:pb-3"
              >
                <span className="size-4 rounded-full bg-muted" />
                <span className={cn("h-2 rounded-full bg-muted", width)} />
              </div>
            ))}
          </div>
          <div
            className={cn(
              "absolute inset-x-0 flex flex-col overflow-hidden bg-card transition-[top,height] duration-200 motion-reduce:transition-none",
              settings.stickBottom ? "border-t" : "border-b"
            )}
            style={{
              top: settings.stickBottom ? chatHeight : "0%",
              height: tlHeight,
            }}
          >
            <div className="shrink-0 px-2 py-1 text-xs font-medium">
              TLdex [{lang}]
            </div>
            {/* Reversed, so that text too large to fit loses its oldest lines. */}
            <div
              className="flex min-h-0 flex-1 flex-col-reverse overflow-hidden px-2 pb-1 leading-[1.35]"
              style={{ fontSize: settings.fontSize }}
            >
              <div className="mb-auto shrink-0">
                {messages.map((message) => {
                  const shown = shouldShowLive(message, NOBODY, settings)
                  return (
                    <div
                      key={message.name}
                      className={cn(
                        "grid transition-[grid-template-rows,opacity] duration-200 motion-reduce:transition-none",
                        shown ? "grid-rows-[1fr]" : "grid-rows-[0fr] opacity-0"
                      )}
                    >
                      <div className="min-h-0 overflow-hidden">
                        <MessageRow
                          message={message}
                          withAuthor
                          active={false}
                        />
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
