import { create } from "zustand"

import { UI_LANGS } from "@/lib/consts"
import enMessages from "@/locales/en/ui.yml"

/**
 * Translations live in src/locales/<locale>/ui.yml and are managed through
 * Crowdin. The files use the vue-i18n message format of the previous UI
 * (`{0}` / `{name}` placeholders, `a | b` plural forms, list values), which
 * this small runtime understands directly so no translation needs converting.
 */

type Messages = { [key: string]: Messages | string | string[] }
type Params = Record<string, string | number> | (string | number)[]

/**
 * A build splits each file in two, see scripts/vite-messages.ts: `core` is what
 * the main chunk uses, and `rest` comes with the first page that needs it.
 */
const coreLoaders = import.meta.glob<{ default: Messages }>([
  "../locales/*/ui.yml",
  "!../locales/en/ui.yml",
])
const restLoaders = import.meta.glob<{ default: Messages }>(
  "../locales/*/ui.yml",
  { query: "?rest" }
)

let fallback = enMessages as Messages

interface I18nStore {
  lang: string
  core: Messages
  rest: Messages
}

const useI18nStore = create<I18nStore>(() => ({
  lang: "en",
  core: fallback,
  rest: {},
}))

function lookup(messages: Messages, key: string): unknown {
  let node: unknown = messages
  for (const part of key.split(".")) {
    if (node === null || typeof node !== "object") return undefined
    node = (node as Record<string, unknown>)[part]
  }
  return node
}

function interpolate(message: string, params?: Params): string {
  if (!params) return message
  return message.replace(/\{(\w+)\}/g, (match, name: string) => {
    const value = Array.isArray(params) ? params[Number(name)] : params[name]
    return value === undefined ? match : String(value)
  })
}

function resolve({ core, rest }: I18nStore, key: string): unknown {
  return lookup(core, key) ?? lookup(rest, key) ?? lookup(fallback, key)
}

function translate(state: I18nStore, key: string, params?: Params): string {
  const message = resolve(state, key)
  return typeof message === "string" ? interpolate(message, params) : key
}

/** vue-i18n plural rule: "zero | one | many" or "one | many". */
function translatePlural(
  state: I18nStore,
  key: string,
  count: number,
  params?: Params
): string {
  const message = resolve(state, key)
  if (typeof message !== "string") return key
  const forms = message.split("|").map((form) => form.trim())
  let form = forms[0]
  if (forms.length === 2) form = count === 1 ? forms[0] : forms[1]
  if (forms.length >= 3) form = forms[Math.min(count, 2)]
  const merged = Array.isArray(params) ? params : { n: count, count, ...params }
  return interpolate(form, merged)
}

export interface Translator {
  /** Translates a key, falling back to English and then to the key itself. */
  t: (key: string, params?: Params) => string
  /** Translates a key that has plural forms. */
  tc: (key: string, count: number, params?: Params) => string
  /** Returns a list-valued message, e.g. the grid size names. */
  tl: (key: string) => string[]
  lang: string
}

function makeTranslator(state: I18nStore): Translator {
  return {
    lang: state.lang,
    t: (key, params) => translate(state, key, params),
    tc: (key, count, params) => translatePlural(state, key, count, params),
    tl: (key) => {
      const value = resolve(state, key)
      return Array.isArray(value) ? value.map(String) : []
    },
  }
}

let memo: { state: I18nStore; translator: Translator } | null = null

function selectTranslator(state: I18nStore): Translator {
  if (memo?.state !== state) {
    memo = { state, translator: makeTranslator(state) }
  }
  return memo.translator
}

export function useT(): Translator {
  return useI18nStore(selectTranslator)
}

/** For code outside React (toasts, document titles set from effects). */
export function getT(): Translator {
  return selectTranslator(useI18nStore.getState())
}

const ENGLISH = "../locales/en/ui.yml"

const localeFile = (lang: string) =>
  `../locales/${UI_LANGS.find((l) => l.val === lang)?.dir ?? "en"}/ui.yml`

let requested = "en"
let restNeeded = false

export async function setLanguage(lang: string): Promise<void> {
  requested = lang
  document.documentElement.lang = intlLocale(lang)

  const load = coreLoaders[localeFile(lang)]
  let core = fallback
  if (load) {
    try {
      core = (await load()).default
    } catch {
      // Stays in English.
    }
  }
  if (restNeeded) await loadRest().catch(() => {})
  // A newer request may have superseded this one while it was loading.
  if (requested === lang) useI18nStore.setState({ lang, core })
}

async function loadRest(): Promise<void> {
  const lang = requested
  const load = restLoaders[localeFile(lang)] ?? restLoaders[ENGLISH]
  const { default: rest } = await load().catch(restLoaders[ENGLISH])
  if (requested === lang && useI18nStore.getState().rest !== rest)
    useI18nStore.setState({ rest })
}

/**
 * Has the strings of lazily loaded code ready by the time it runs. The build
 * puts this around every `import()` that needs it; don't call it yourself.
 */
export async function withMessages<T>(module: Promise<T>): Promise<T> {
  restNeeded = true
  const [loaded] = await Promise.all([module, loadRest()])
  return loaded
}

// Dev only: apply edits to the English bundle without a page reload. The
// store gets a fresh state object so useT() consumers re-render.
if (import.meta.hot) {
  import.meta.hot.accept("../locales/en/ui.yml", (mod) => {
    if (!mod) return
    const next = mod.default as Messages
    const { core } = useI18nStore.getState()
    const wasFallback = core === fallback
    fallback = next
    useI18nStore.setState({ core: wasFallback ? next : core })
  })
}

const INTL_OVERRIDES: Record<string, string> = {
  "lol-UWU": "en",
  "lol-PEKO": "en",
  zh: "zh-TW",
}

/** BCP 47 tag to hand to `Intl` for a UI language. */
export function intlLocale(lang: string): string {
  return INTL_OVERRIDES[lang] ?? lang
}
