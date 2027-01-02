import type { UiLang } from "./lib/ui-langs.ts"

/**
 * What is coming in the next build, shown in the "update available" toast. Viewers
 * see it once. If the updateMessage provides empty `en`, shows
 * the generic `views.app.update_minor` as fallback. Languages are the `val`s of UI_LANGS;
 * any left out get English.
 *
 * Use short phrases, don't use claudish. K.I.S.S
 *
 * type UiLang = "id" | "en" | "en-CA" | "en-GB" | "lol-UWU" | "lol-PEKO" | "ja" | "zh" | "zh-CN" | "ko" | "es-ES" | "es" | "ms" | "ru" | "pt" | "de" | "it" | "fr" | "tr" | "vi" | "hu" | "th"
 */
export const updateMessage: { en: string } & { [lang in UiLang]?: string } = {
  en: "turn on 24/7 filter for everybody",
  "lol-UWU": "tuwn on 24/7 fiwtew fow evewybody uwu",
  "lol-PEKO": "turn on 24/7 filter for everybody peko",
  ja: "全ユーザーで常時配信フィルターを有効化",
  zh: "為所有使用者啟用全天候實況篩選器",
  "zh-CN": "为所有用户启用全天候直播过滤器",
  ko: "모든 사용자에게 상시 방송 필터 적용",
  "es-ES": "Filtro de directos 24/7 activado para todos",
  es: "Filtro de streams 24/7 activado para todos",
  ms: "Penapis siaran 24/7 diaktifkan untuk semua pengguna",
  id: "Filter siaran 24/7 diaktifkan untuk semua pengguna",
  ru: "Фильтр круглосуточных стримов включён для всех",
  pt: "Filtro de lives 24/7 ativado para todos",
  de: "Filter für Dauerstreams für alle aktiviert",
  it: "Filtro per le dirette 24/7 attivato per tutti",
  fr: "Filtre des directs en continu activé pour tout le monde",
  tr: "7/24 yayın filtresi herkes için etkinleştirildi",
  vi: "Bật bộ lọc stream 24/7 cho mọi người",
  hu: "A folyamatos streamek szűrője mindenkinél bekapcsolva",
  th: "เปิดตัวกรองสตรีมตลอด 24 ชั่วโมงสำหรับทุกคน",
}
