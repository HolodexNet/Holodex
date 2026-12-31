import { useId, useState, type CSSProperties, type ReactNode } from "react"
import { cn } from "cn"
import { LOGO_FRONT_PATH } from "@/components/common/logo"
import {
  LogoTwitchIcon,
  MusicNotesFillIcon,
  RadioIcon,
} from "@/components/icons"
import { OrgIcon, orgIconSrc } from "@/components/layout/org-selector"
import { useT } from "@/lib/i18n"
import { useOrgs } from "@/lib/queries"
import type { Org } from "@/lib/types"

/** The feed's icon for these orgs is one member's avatar, not a shared logo. */
const JACKET_EDITIONS: Partial<Record<string, "indie" | "twitch">> = {
  Independents: "indie",
  "Twitch Independents": "twitch",
}

/** Back to front: [scale, opacity at the lit corner, opacity at the far one]. */
const MARK_LAYERS = [
  [5.6, 0.1, 0.02],
  [3.8, 0.16, 0.03],
  [2.3, 0.22, 0.05],
] as const

/** One oversized logo triangle in nested layers, bleeding off the right edge. */
function ArtworkMark() {
  const id = "mark" + useId().replace(/[^a-zA-Z0-9_-]/g, "")
  return (
    <svg
      viewBox="0 0 100 100"
      aria-hidden="true"
      className="music-artwork-mark"
    >
      <defs>
        {MARK_LAYERS.map(([scale, lit, far]) => (
          <linearGradient key={scale} id={`${id}-${scale}`} x2="1" y2="1">
            <stop stopColor="#fff" stopOpacity={lit} />
            <stop offset="1" stopColor="#fff" stopOpacity={far} />
          </linearGradient>
        ))}
      </defs>
      {MARK_LAYERS.map(([scale]) => (
        <path
          key={scale}
          d={LOGO_FRONT_PATH}
          // The last translate puts the triangle's centroid at the origin.
          transform={`translate(62 37) rotate(-19) scale(${scale}) translate(-7.1 -11.35)`}
          fill={`url(#${id}-${scale})`}
        />
      ))}
    </svg>
  )
}

/** The pressed-CD jacket for an org's "Best of" mix; music.css draws the print. */
function BestOfJacket({
  org,
  tone,
  className,
  children,
}: {
  org: string
  tone: number
  className?: string
  children: ReactNode
}) {
  const { t } = useT()
  const orgs = useOrgs()
  const edition = JACKET_EDITIONS[org]
  const resolved: Org = orgs.data?.find((item) => item.name === org) ?? {
    name: org,
  }
  return (
    <div
      className={cn("music-artwork music-jacket", className)}
      data-tone={tone}
      data-edition={edition}
      style={
        !edition && resolved.icon
          ? ({
              "--org-icon": `url("${orgIconSrc(resolved.icon, 200)}")`,
            } as CSSProperties)
          : undefined
      }
    >
      <div className="music-jacket-art">{children || <ArtworkMark />}</div>
      <div className="music-jacket-obi" aria-hidden="true">
        <span className="music-jacket-mark">
          {edition === "indie" ? (
            <span className="music-jacket-stamp">INDIE</span>
          ) : edition === "twitch" ? (
            <LogoTwitchIcon />
          ) : (
            <OrgIcon org={resolved} size={200} />
          )}
        </span>
        <span className="music-jacket-type">
          <strong>{t("musicdex.common.bestOf")}</strong>
          <small>{org}</small>
        </span>
      </div>
    </div>
  )
}

/** Keep unavailable channel artwork from leaving broken images in the catalog. */
export function MusicArtwork({
  src,
  radio = false,
  title,
  seed = title || "musicdex",
  label,
  bestOf,
  className,
  priority = false,
}: {
  src?: string
  radio?: boolean
  title?: string
  seed?: string
  label?: string
  /** Organization whose "Best of" mix this is; draws the jacket instead. */
  bestOf?: string
  className?: string
  priority?: boolean
}) {
  const [failed, setFailed] = useState<string>()
  const hasImage = !!src && failed !== src
  const mix = !!label && !radio
  const tone = [...seed].reduce((sum, char) => sum + char.charCodeAt(0), 0) % 5
  const image = hasImage && (
    <img
      src={src}
      alt=""
      loading={priority ? "eager" : "lazy"}
      fetchPriority={priority ? "high" : undefined}
      decoding="async"
      onError={() => setFailed(src)}
      className="size-full object-cover"
    />
  )
  if (bestOf)
    return (
      <BestOfJacket org={bestOf} tone={tone} className={className}>
        {image}
      </BestOfJacket>
    )
  return (
    <div
      className={cn(
        "music-artwork",
        radio && "music-artwork-radio",
        mix && "music-artwork-mix",
        className
      )}
      data-tone={tone}
      style={{ "--art-tone": tone } as CSSProperties}
    >
      <div className="music-artwork-fallback" aria-hidden="true">
        <ArtworkMark />
        {radio ? <RadioIcon /> : <MusicNotesFillIcon />}
        {!hasImage && title && !label && <strong>{title}</strong>}
      </div>
      {(!mix || hasImage) && <div className="music-artwork-image">{image}</div>}
      {radio && !hasImage && (
        <span className="music-record-center" aria-hidden="true" />
      )}
      {label && (
        <span className="music-artwork-label" aria-hidden="true">
          {label}
        </span>
      )}
    </div>
  )
}
