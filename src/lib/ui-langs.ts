/** UI languages. `dir` is the folder under src/locales. */
export const UI_LANGS = [
  { val: "en", dir: "en", display: "English", credit: "@Holodex" },
  {
    val: "en-CA",
    dir: "en",
    display: "English (Canadian)",
    credit: "@Holodex",
  },
  { val: "en-GB", dir: "en", display: "English (British)", credit: "@Holodex" },
  {
    val: "lol-UWU",
    dir: "lol-UWU",
    display: "English (UwU)",
    credit: "Doubleturtle#3660",
  },
  {
    val: "lol-PEKO",
    dir: "lol-PEKO",
    display: "English (PEKO)",
    credit: "Doubleturtle#3660",
  },
  {
    val: "ja",
    dir: "ja-JP",
    display: "日本語",
    credit: "Yourein#3960,Saginomiya#2353",
  },
  { val: "zh", dir: "zh-TW", display: "繁體中文", credit: "angel84326#7887" },
  { val: "zh-CN", dir: "zh-CN", display: "简体中文", credit: "ttg#6038" },
  { val: "ko", dir: "ko-KR", display: "한국어", credit: "AlexKoala#0253" },
  {
    val: "es-ES",
    dir: "es-ES",
    display: "Español España",
    credit: "TraduSquare (Darkc0m y D3fau4)",
  },
  { val: "es", dir: "es-MX", display: "Español Latino", credit: "Aldo#3682" },
  { val: "ms", dir: "ms-MY", display: "Bahasa Melayu", credit: "Admiy#8261" },
  {
    val: "id",
    dir: "id-ID",
    display: "Bahasa Indonesia",
    credit: "alcyneous#2803",
  },
  {
    val: "ru",
    dir: "ru-RU",
    display: "Русский язык",
    credit: "kirillbarnaul#8499",
  },
  {
    val: "pt",
    dir: "pt-BR",
    display: "Português Brasileiro",
    credit: "Ash Niartis#5090",
  },
  {
    val: "de",
    dir: "de-DE",
    display: "Deutsch",
    credit: "DatJocab#1803, Doubleturtle#3660",
  },
  { val: "it", dir: "it-IT", display: "Italiano", credit: "テオさん#0139" },
  {
    val: "fr",
    dir: "fr-FR",
    display: "Français",
    credit: "pinembour#7770,Derasiel △#0002",
  },
  {
    val: "tr",
    dir: "tr-TR",
    display: "Türkçe",
    credit: "creeperkafasipw#1861",
  },
  {
    val: "vi",
    dir: "vi-VN",
    display: "Tiếng Việt",
    credit: "Pooh#6666,Dead xda member#4848,#Hiraoka Yukio#3042",
  },
  {
    val: "hu",
    dir: "hu-HU",
    display: "Magyar",
    credit: "kuroihikikomori#7216",
  },
  { val: "th", dir: "th-TH", display: "ไทย", credit: "SnowNeko#0282" },
] as const

export type UiLang = (typeof UI_LANGS)[number]["val"]
