/** Unsaved edits to a channel, and what they turn into when saved. */
import type {
  ChannelFields,
  ChannelPatch,
  EditorChannel,
  Suborg,
  SuborgCode,
} from "./types.ts"

export type ChannelField = keyof ChannelFields
/** Holds only the fields that were typed away from what was loaded. */
export type ChannelDraft = Partial<ChannelFields>

export const CHANNEL_LANGS = [
  { value: "en", label: "English" },
  { value: "ja", label: "日本語" },
  { value: "zh", label: "中文" },
  { value: "ko", label: "한국어" },
  { value: "es", label: "Español" },
  { value: "fr", label: "Français" },
  { value: "th", label: "ไทย" },
  { value: "id", label: "Bahasa Indonesia / Melayu" },
  { value: "ru", label: "Русский" },
  { value: "vi", label: "Tiếng Việt" },
]

export function fieldsOf(channel: EditorChannel): ChannelFields {
  return {
    english_name: channel.english_name || null,
    org: channel.org || null,
    suborg: channel.suborg || null,
    lang: channel.lang || null,
    twitter: channel.twitter || null,
    twitch: channel.twitch || null,
    inactive: !!channel.inactive,
  }
}

const saved = (value: string | boolean | null | undefined) =>
  typeof value === "string" ? value.trim() || null : (value ?? null)

/** The fields whose saved value would differ from the channel's. */
export function changedFields(
  channel: EditorChannel,
  draft: ChannelDraft
): ChannelField[] {
  const original = fieldsOf(channel)
  return (Object.keys(draft) as ChannelField[]).filter(
    (field) => saved(draft[field]) !== saved(original[field])
  )
}

export function editDraft(
  channel: EditorChannel,
  draft: ChannelDraft,
  change: ChannelDraft
): ChannelDraft {
  const original = fieldsOf(channel)
  const next: ChannelDraft = { ...draft, ...change }
  // A group belongs to its org, so leaving the org leaves the group.
  if ("org" in change && change.org !== (draft.org ?? original.org)) {
    if (change.org === original.org) delete next.suborg
    else next.suborg = null
  }
  for (const field of Object.keys(next) as ChannelField[]) {
    // Compared untrimmed: trimming here would eat the space being typed.
    if ((next[field] || null) === (original[field] || null)) delete next[field]
  }
  return next
}

export function patchOf(
  channel: EditorChannel,
  draft: ChannelDraft
): ChannelPatch {
  const fields = changedFields(channel, draft)
  return {
    changes: Object.fromEntries(
      fields.map((field) => [field, saved(draft[field])])
    ),
    expected: Object.fromEntries(
      fields.map((field) => [field, channel[field] ?? null])
    ),
  }
}

/** Takes a handle, @handle or profile link, as pasted from a browser. */
export function normalizeHandle(input: string): string {
  return input
    .trim()
    .replace(
      /^(?:https?:\/\/)?(?:www\.)?(?:twitter\.com|x\.com|twitch\.tv)\//i,
      ""
    )
    .replace(/^@/, "")
    .replace(/[/?#].*$/, "")
}

export function handleError(value: string | null, max: number): string | null {
  if (!value) return null
  if (!/^\w+$/.test(value)) return "Only letters, numbers and underscores."
  return value.length > max ? `At most ${max} characters.` : null
}

export function splitSuborg(suborg: string) {
  return { code: suborg.slice(0, 2), name: suborg.slice(2) }
}

/** Codes may end in a space, as in "c 1st Generation", but not start with one. */
export function joinSuborg(code: string, name: string): string {
  const typed = code.trimStart()
  return (/^\d$/.test(typed) ? typed.padStart(2, "0") : typed.padEnd(2)) + name
}

const CODE_DIGITS = "0123456789abcdefghijklmnopqrstuvwxyz"

/** A code that lists a new group after the ones an organization has. */
export function newGroupCode(groups: readonly Suborg[]): string {
  const last = groups.findLast((group) => group.group)
  if (!last) return "00"
  const { code } = splitSuborg(last.max)
  if (/^\d\d$/.test(code) && code !== "99")
    return String(Number(code) + 1).padStart(2, "0")
  const [first, second] = [...code.toLowerCase()].map((digit) =>
    CODE_DIGITS.indexOf(digit)
  )
  const next = first * 36 + second + 1
  return first < 0 || next >= 36 * 36
    ? "zz"
    : CODE_DIGITS[Math.floor(next / 36)] + CODE_DIGITS[next % 36]
}

/** The code most of a group's active members have. */
export function usualCode({ codes }: Suborg): string {
  const active = ({ count, inactive }: SuborgCode) => count - inactive
  return codes.reduce((best, code) =>
    active(code) > active(best) ? code : best
  ).code
}

/** The groups a new one would be listed between. */
export function groupNeighbors(groups: readonly Suborg[], suborg: string) {
  const named = groups.filter((group) => group.group)
  return {
    after: named.findLast((group) => group.min.localeCompare(suborg, "en") < 0)
      ?.group,
    before: named.find((group) => group.min.localeCompare(suborg, "en") > 0)
      ?.group,
  }
}

export function channelTitle(channel: EditorChannel): string {
  return channel.english_name || channel.name || channel.id
}

/** A pasted channel link searches for what identifies the channel in it. */
export function searchTerm(input: string): string {
  const linked = input.match(
    /youtube\.com\/(?:channel\/(UC[\w-]{22})|(@[^/?#\s]+))/
  )
  return linked?.[1] ?? linked?.[2] ?? input.trim()
}

export function shortDate(value: string | null): string {
  return value
    ? new Date(value).toLocaleDateString("en", {
        month: "short",
        day: "numeric",
        year: "numeric",
      })
    : "—"
}
