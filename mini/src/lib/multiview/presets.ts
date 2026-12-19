import { decodeLayout } from "./codec.ts"
import type { DecodedLayout, NamedLayout } from "./types.ts"

interface PresetDefinition {
  layout: string
  name: string
  /** Video count this preset is the auto-layout choice for. */
  default?: number
  /** Tall videos: a poor fit when auto-layout is only making room. */
  portrait?: boolean
}

/** The desktop layouts of Holodex v4, in its order, with plain-text names. */
const DEFINITIONS: readonly PresetDefinition[] = [
  { layout: "AAYY", name: "1 video" },
  { layout: "AAUY,UAEYchat0", name: "Side Chat 1", default: 1 },
  { layout: "AAMY,MAMY", name: "2 videos", default: 2 },
  { layout: "AARM,AMRM,RAHYchat", name: "Side Chat 2" },
  { layout: "AAOM,AMOM,OAFYchat,TAFYchat", name: "2 videos + 2 chats" },
  { layout: "AAMY,MAMM,MMMM", name: "1 big + 2", default: 3 },
  {
    layout: "AAMM,AMMM,MAMM,MMGMchat,SMGMchat",
    name: "3 videos + 2 chats",
  },
  { layout: "AAMM,AMMM,MAMM,MMMM", name: "2x2 videos" },
  {
    layout: "AAKM,KAKM,UAEMchat0,AMKM,KMKM,UMEMchat0",
    name: "2x2 videos + 2 chats",
    default: 4,
  },
  {
    layout: "PAJM,AAJM,AMJM,PMJM,JADMchat0,JMDMchat0,MADMchat0,MMDMchat0",
    name: "2x2 videos + 4 chats",
  },
  { layout: "SAGYchat,AAJM,AMJM,JAJM,JMJM", name: "2x2 videos + 1 chat" },
  { layout: "AAMP,APIJ,IPIJ,MAMP,QPIJ", name: "5 videos", default: 5 },
  {
    layout: "AAIM,AMIM,IAIM,QMIM,QAIM,MMEMchat0,IMEMchat0",
    name: "5 videos + 2 chats",
    default: 5,
  },
  { layout: "AAIM,AMIM,IAIM,IMIM,QAIM,QMIM", name: "2x3 videos", default: 6 },
  { layout: "AAQQ,AQII,IQII,QAII,QIII,QQII", name: "1 big + 5" },
  {
    layout: "AAJM,AMJM,JAJM,JMJM,SAGI,SIGI,SQGI",
    name: "7 videos",
    default: 7,
  },
  {
    layout: "AAKM,AMKM,RAHI,KAHI,RQHI,KQHI,KIHI,RIHI",
    name: "8 videos",
    default: 8,
  },
  {
    layout: "AAII,AIII,AQII,IAII,IIII,IQII,QAII,QIII,QQII",
    name: "3x3 videos",
    default: 9,
  },
  {
    layout: "AAGI,GAGI,MAGI,AIGI,GIGI,MIGI,AQGI,GQGI,MQGI,SAGYchat",
    name: "3x3 videos + 1 chat",
  },
  {
    layout:
      "AAHI,AQHI,AIHI,HAHI,HIHI,HQHI,OAHI,OIHI,OQHI,VIDIchat0,VADIchat0,VQDIchat0",
    name: "3x3 videos + 3 chats",
  },
  {
    layout: "AAML,MAML,ALGH,GLGH,MLGH,SLGH,ASGG,GSGG,MSGG,SSGG",
    name: "Among Us 1",
    default: 10,
  },
  {
    layout: "AAKL,KAKL,UAEYchat,ALFH,FLFH,KLFH,PLFH,ASFG,FSFG,KSFG,PSFG",
    name: "Among Us 2",
  },
  { layout: "AASR,SAGYchat,ARGH,GRGH,MRGH", name: "Sports Fes 1" },
  {
    layout: "AAMM,SAGYchat,AMGG,ASGG,GMGG,GSGG,MAGG,MGGG,MMGG,MSGG",
    name: "Sports Fes 2",
  },
  {
    layout: "GAMM,GMMM,AAGG,AGGG,AMGG,ASGG,SAGG,SGGG,SMGG,SSGG",
    name: "Sports Fes 3",
  },
  {
    layout: "AAIK,IAIK,QAIK,AKGH,GKGH,MKGH,SKGH,SRGH,ARGH,MRGH,GRGH",
    name: "Among Us 3",
    default: 11,
  },
  {
    layout: "AAGI,GAGI,MAGI,AIGI,GIGI,MIGI,SIGI,SQGI,AQGI,MQGI,GQGI,SAGI",
    name: "4x3",
    default: 12,
  },
  {
    layout: "AAMM,MMGG,AMGG,GMGG,MGGG,SSGG,MSGG,MAGG,SMGG,SGGG,SAGG,ASGG,GSGG",
    name: "13 videos",
    default: 13,
  },
  {
    layout:
      "AMJM,OMFG,OGFG,TGFG,JMFG,AAJM,OAFG,TMFG,JAFG,TSFG,OSFG,JGFG,TAFG,JSFG",
    name: "14 videos",
    default: 14,
  },
  {
    layout:
      "AGGG,MMGG,MGGG,SGGG,GMGG,AAGG,MAGG,SMGG,GAGG,SSGG,MSGG,GGGG,SAGG,GSGG,AMGG,ASGG",
    name: "4x4",
    default: 16,
  },
  {
    layout: "AAHY,HAHY,OAFYchat,TAFYchat",
    name: "2 portrait + 2 chats",
    portrait: true,
  },
  {
    layout: "AAGY,GAGY,MAGY,SAGYchat",
    name: "3 portrait + 1 chat",
    portrait: true,
  },
  {
    layout: "AAMM,AMMM,MAHY,TAFYchat2",
    name: "2 videos + 1 portrait + 1 chat",
    portrait: true,
  },
]

export const PRESETS: readonly NamedLayout[] = DEFINITIONS.map((def) => {
  const decoded = decodeLayout(def.layout)
  // The table is fixed, so this can only fail while editing it.
  if (!decoded) throw new Error(`Invalid multiview preset: ${def.layout}`)
  return {
    ...decoded,
    name: def.name,
    isDefault: !!def.default,
    portrait: !!def.portrait,
  }
})

export interface PresetGroup {
  videoCount: number
  presets: NamedLayout[]
}

export function groupPresets(
  presets: readonly NamedLayout[] = PRESETS
): PresetGroup[] {
  const groups = new Map<number, PresetGroup>()
  for (const preset of presets) {
    const group = groups.get(preset.videoCount) ?? {
      videoCount: preset.videoCount,
      presets: [],
    }
    group.presets.push(preset)
    groups.set(preset.videoCount, group)
  }
  return [...groups.values()].sort((a, b) => a.videoCount - b.videoCount)
}

/**
 * The layout auto-layout grows into for `videoCount` videos next to `chats`
 * chats: the default for that count whose chat count fits best. When no
 * default can keep every chat, any layout of that size that can; failing that
 * the default with the most chats, since some must go. With no default for the
 * count (15, say) the next bigger one is used.
 */
export function pickAutoPreset(
  videoCount: number,
  chats: number
): DecodedLayout | null {
  const defaults = PRESETS.filter((p) => p.isDefault)
  const bySize = (count: number) =>
    defaults.filter((p) => p.videoCount === count)
  let candidates = bySize(videoCount)
  if (!candidates.length) {
    const next = defaults
      .map((p) => p.videoCount)
      .filter((count) => count > videoCount)
    if (!next.length) return null
    candidates = bySize(Math.min(...next))
  }
  const closest = (list: readonly NamedLayout[]) =>
    [...list].sort(
      (a, b) => Math.abs(a.chatCount - chats) - Math.abs(b.chatCount - chats)
    )[0]

  const keeping = candidates.filter((p) => p.chatCount >= chats)
  if (keeping.length) return closest(keeping)
  const roomier = PRESETS.filter(
    (p) =>
      !p.portrait &&
      p.videoCount === candidates[0].videoCount &&
      p.chatCount >= chats
  )
  if (roomier.length) return closest(roomier)
  return [...candidates].sort((a, b) => b.chatCount - a.chatCount)[0]
}
