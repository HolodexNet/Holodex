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
  en: "MultiView stream times and hover previews",
  "lol-UWU": "MuwtiView stweam times and hovew pweviews uwu",
  "lol-PEKO": "MultiView stream times and hover previews peko",
  ja: "MultiViewに配信時間とホバー時のプレビューを追加",
  zh: "MultiView 新增直播時間和滑鼠懸停預覽",
  "zh-CN": "MultiView 新增直播时间和鼠标悬停预览",
  ko: "MultiView 방송 시간 표시 및 마우스 오버 미리보기",
  "es-ES":
    "Horarios de directos y vistas previas al pasar el cursor en MultiView",
  es: "Horarios de streams y vistas previas al pasar el cursor en MultiView",
  ms: "Waktu siaran dan pratonton apabila kursor dihalakan dalam MultiView",
  id: "Waktu siaran dan pratinjau saat kursor diarahkan di MultiView",
  ru: "Время трансляций и предпросмотр при наведении в MultiView",
  pt: "Horários das lives e prévias ao passar o cursor no MultiView",
  de: "Streamzeiten und Vorschau beim Darüberfahren in MultiView",
  it: "Orari delle dirette e anteprime al passaggio del mouse in MultiView",
  fr: "Horaires des directs et aperçus au survol dans MultiView",
  tr: "MultiView'da yayın saatleri ve fareyle üzerine gelince önizleme",
  vi: "Thời gian phát sóng và bản xem trước khi rê chuột trong MultiView",
  hu: "Közvetítési idők és előnézet egérmutatóra a MultiView nézetben",
  th: "เวลาไลฟ์และตัวอย่างเมื่อชี้เมาส์ใน MultiView",
}
