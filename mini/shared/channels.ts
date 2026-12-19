/**
 * The tracked channel list. `channels.json` (repo root of mini/) decides WHICH
 * channels are tracked and is edited by hand; this file only adds the display
 * group. A channel missing from GROUPS falls back to DEFAULT_GROUP ("jp"), so adding a channel
 * to the JSON never needs a code change (verify-channels.mjs warns about it).
 */
import type { Group } from "./live.ts"
import list from "../channels.json" with { type: "json" }

export interface ChannelSeed {
  id: string
  /** English display name. */
  name: string
  group: Group
}

/** Group by channel id; ids missing here (see verify-channels.mjs) get DEFAULT_GROUP. */
export const GROUPS: Readonly<Record<string, Group>> = {
  // official
  "UCJFZiqLMntJufDCHc6bQixg": "official", // hololive
  "UCotXwY6s8pWmuWd_snKYjhg": "official", // hololive English
  "UCfrWoRGlawPQDQxxeIDRP0Q": "official", // hololive Indonesia
  "UC10wVt6hoQiwySRhz7RdOUA": "official", // hololive ReGLOSS
  "UCu2n3qHuOuQIygREMnWeQWg": "official", // hololive FLOW GLOW
  "UCAHwWUotyS3l2qBetFDsjgQ": "official", // ASOBI★MAWARI-TAI!
  "UCozx5csNhCx1wsVq3SZVkBQ": "official", // holoAN room
  // en
  "UCL_qhgtOy0dy1Agp8vkySQg": "en", // Mori Calliope
  "UCHsx4Hqa-1ORjQTh9TYDhww": "en", // Takanashi Kiara
  "UCMwGHR0BTZuLsmjY_NT5Pwg": "en", // Ninomae Ina'nis
  "UCyl1z3jo3XHR1riLFKG5UAg": "en", // Watson Amelia
  "UCoSrY_IQQVpmIRZ9Xf-y93g": "en", // Gawr Gura
  "UC8rcEBzJSleTkf_-agPM20g": "en", // IRyS
  "UCO_aKKYxn4tvrqPjcTzZ6EQ": "en", // Ceres Fauna
  "UCmbs8T6MWqUHP1tIQvSgKrg": "en", // Ouro Kronii
  "UCgmPnx-EEeOrZSg5Tiw7ZRQ": "en", // Hakos Baelz
  "UC3n5uGu18FoCy23ggWWp8tA": "en", // Nanashi Mumei
  "UCsUj0dszADCGbF3gNrQEuSQ": "en", // Tsukumo Sana
  "UCgnfPPb9JI3e9A4cXHnWbyg": "en", // Shiori Novella
  "UC9p_lqQ0FEDz327Vgf5JwqA": "en", // Koseki Bijou
  "UC_sFNM0z0MWm9A6WlKPuMMg": "en", // Nerissa Ravencroft
  "UCt9H_RpQzhxzlyBxFqrdHqA": "en", // FUWAMOCO
  "UCW5uhrG1eCBYditmhL0Ykjw": "en", // Elizabeth Rose Bloodflame
  "UCDHABijvPBnJm7F-KlNME3w": "en", // Gigi Murin
  "UCvN5h1ShZtc7nly3pezRayg": "en", // Cecilia Immergreen
  "UCl69AEx4MdqMZH7Jtsm7Tig": "en", // Raora Panthera
  // id
  "UCOyYb1c43VlX9rc_lT6NKQw": "id", // Ayunda Risu
  "UCP0BspO_AMEe3aQqqpo89Dg": "id", // Moona Hoshinova
  "UCAoy6rzhSf4ydcYjJw3WoVg": "id", // Airani Iofifteen
  "UCYz_5n-uDuChHtLo7My1HnQ": "id", // Kureiji Ollie
  "UC727SQYUvx5pDDGQpTICNWg": "id", // Anya Melfissa
  "UChgTyjG-pdNvxxhdsXfHQ5Q": "id", // Pavolia Reine
  "UCTvHWSfBZgtxE4sILOaurIQ": "id", // Vestia Zeta
  "UCZLZ8Jjx_RN2CXloOmgTHVg": "id", // Kaela Kovalskia
  "UCjLEmnpCNeisMxy134KPwWw": "id", // Kobo Kanaeru
  // devis
  "UCWQtYtq9EOB4-I5P-3fh8lA": "devis", // Otonose Kanade
  "UCtyWhCj3AqKh2dXctLkDtng": "devis", // Ichijou Ririka
  "UCdXAk5MpyLD8594lm_OvtGQ": "devis", // Juufuutei Raden
  "UC1iA6_NT4mtAcIII6ygrvCw": "devis", // Todoroki Hajime
  "UCMGfV7TVTmHhEErVJg1oHBQ": "devis", // Hiodoshi Ao
  "UC9LSiN9hXI55svYEBrrK-tw": "devis", // Isaki Riona
  "UCuI_opAVX6qbxZY-a-AxFuQ": "devis", // Koganei Niko
  "UCjk2nKmHzgH5Xy-C5qYRd5A": "devis", // Mizumiya Su
  "UCKMWFR6lAstLa7Vbf5dH7ig": "devis", // Rindo Chihaya
  "UCGzTVXqMQHa4AgJVJIVvtDQ": "devis", // Kikirara Vivi
  // jp (ASOBI★MAWARI-TAI! members are a guess: the official site has no JP/EN branch for them)
  "UCp6993wxpyDPHUpavwDFqgg": "jp", // Tokino Sora
  "UCDqI2jOz0weumE8s7paEk6g": "jp", // Robocosan
  "UC-hM6YJuNYVAmUWxeIr9FeA": "jp", // Sakura Miko
  "UC5CwaMl1eIgY8h02uZw7u8A": "jp", // Hoshimachi Suisei
  "UC0TXe_LYZ4scaW2XMyi5_kw": "jp", // AZKi
  "UCFTLzh12_nrtzqBPsTCqenA": "jp", // Aki Rosenthal
  "UCdn5BQ06XqgXoAxIhbqw5Rg": "jp", // Shirakami Fubuki
  "UCQ0UDLQCjY0rmuxCDE38FGg": "jp", // Natsuiro Matsuri
  "UC1CfXB_kRs3C-zaeTG3oGyg": "jp", // Akai Haato
  "UC7fk0CB07ly8oSl0aqKkqFg": "jp", // Nakiri Ayame
  "UC1suqwovbL1kzsoaZgFZLKg": "jp", // Yuzuki Choco
  "UCvzGlP9oQwU--Y0r9id_jnA": "jp", // Oozora Subaru
  "UCp-5t9SrOQwXMU7iIjQfARg": "jp", // Ookami Mio
  "UCvaTdHTWBGv3MKj3KVqJVCw": "jp", // Nekomata Okayu
  "UChAnqc_AY5_I3Px5dig3X1Q": "jp", // Inugami Korone
  "UC1DCedRgGHBdm81E1llLhOQ": "jp", // Usada Pekora
  "UCvInZx9h3jC2JzsIzoOebWg": "jp", // Shiranui Flare
  "UCdyqAaZDKHXg4Ahi7VENThQ": "jp", // Shirogane Noel
  "UCCzUftO8KOVkV4wQG1vkUvg": "jp", // Houshou Marine
  "UCqm3BQLlJfvkTsX_hvm0UmA": "jp", // Tsunomaki Watame
  "UC1uv2Oq6kNxgATlCiez59hw": "jp", // Tokoyami Towa
  "UCa9Y57gfeY0Zro_noHRVrnw": "jp", // Himemori Luna
  "UCFKOVgVbGmX65RxO3EtH3iw": "jp", // Yukihana Lamy
  "UCAWSyEs_Io8MtpY3m-zqILA": "jp", // Momosuzu Nene
  "UCUKD-uaobj9jiqB-VXt71mA": "jp", // Shishiro Botan
  "UCK9V2B22uJYu3N7eR_BT9QA": "jp", // Omaru Polka
  "UCENwRMx5Yh42zWpzURebzTw": "jp", // La+ Darknesss
  "UCs9_O1tRPMQTHQ-N_L6FU2g": "jp", // Takane Lui
  "UC6eWCld0KwmyHFbAqK3V-Rw": "jp", // Hakui Koyori
  "UCIBY1ollUsauvVi4hW4cumw": "jp", // Sakamata Chloe
  "UC_vMYWcDjmfdpH6r4TTn1MQ": "jp", // Kazama Iroha
  "UC8eitCE9Z6EwUCs-VUi1blg": "jp", // Achichi Mela
  "UCROQtXcp2loQEmvpe5rhJzQ": "jp", // Sorashina Sopia
  "UCy9mgxB8pn2C4aNK_MPthDQ": "jp", // Suzuna Tsuzuri
  "UCSjQDxud2HkAO2DVD3lwxmw": "jp", // Hyakuto Kyoko
  "UC1opHUrw8rvnsadT-iGp7Cg": "jp", // Minato Aqua
  "UCXTpFs_3PqI41qX2d9tL2Rw": "jp", // Murasaki Shion
  "UCZlDXzGoo7d44bwdNObFacg": "jp", // Amane Kanata
  "UCS9uQI-jC3DE0L4IpXyvr6w": "jp", // Kiryu Coco
}

/** Group used for channels not listed in GROUPS. */
export const DEFAULT_GROUP: Group = "jp"

export const CHANNELS: readonly ChannelSeed[] = list.map((c) => ({
  id: c.channel_id,
  name: c.name_en,
  group: GROUPS[c.channel_id] ?? DEFAULT_GROUP,
}))
