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
  en: "Support update messages",
  "lol-UWU": "Suppowt update messages uwu",
  "lol-PEKO": "Support update messages peko",
  ja: "更新メッセージに対応",
  zh: "支援更新訊息",
  "zh-CN": "支持更新消息",
  ko: "업데이트 메시지 지원",
  "es-ES": "Compatibilidad con mensajes de actualización",
  es: "Soporte para mensajes de actualización",
  ms: "Sokongan mesej kemas kini",
  id: "Dukungan pesan pembaruan",
  ru: "Поддержка сообщений об обновлениях",
  pt: "Suporte a mensagens de atualização",
  de: "Unterstützung für Update-Nachrichten",
  it: "Supporto per i messaggi di aggiornamento",
  fr: "Prise en charge des messages de mise à jour",
  tr: "Güncelleme mesajları desteği",
  vi: "Hỗ trợ thông báo cập nhật",
  hu: "Frissítési üzenetek támogatása",
  th: "รองรับข้อความอัปเดต",
}
