import { useMemo } from "preact/hooks"
import { groupPresets } from "../../lib/multiview/presets.ts"
import type { DecodedLayout } from "../../lib/multiview/types.ts"
import { Dialog } from "./dialog.tsx"

const SIZE = 24

/** A layout drawn to scale; chats show a few text lines. */
function Preview({ layout }: { layout: DecodedLayout }) {
  return (
    <svg
      class="mv-preview"
      viewBox={`0 0 ${SIZE} ${SIZE}`}
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      {layout.slots.map(({ rect, content }, index) => {
        const chat = content?.type === "chat"
        return (
          <g key={index} class={chat ? "is-chat" : "is-video"}>
            <rect
              x={rect.x + 0.25}
              y={rect.y + 0.25}
              width={Math.max(rect.w - 0.5, 0.5)}
              height={Math.max(rect.h - 0.5, 0.5)}
              rx={0.6}
            />
            {chat && rect.h >= 4 && (
              <>
                <line
                  x1={rect.x + 1}
                  x2={rect.x + rect.w - 1}
                  y1={rect.y + 1.5}
                  y2={rect.y + 1.5}
                />
                <line
                  x1={rect.x + 1}
                  x2={rect.x + rect.w - 2}
                  y1={rect.y + 3}
                  y2={rect.y + 3}
                />
              </>
            )}
          </g>
        )
      })}
    </svg>
  )
}

export function PresetsDialog({
  onApply,
  onClose,
}: {
  onApply: (layout: DecodedLayout) => void
  onClose: () => void
}) {
  const groups = useMemo(() => groupPresets(), [])
  return (
    <Dialog title="Layouts" onClose={onClose} wide>
      <div class="mv-presets">
        <p class="mv-hint">
          Your videos and chats move into the new layout without reloading.
        </p>
        {groups.map((group) => (
          <section key={group.videoCount}>
            <h3>
              {group.videoCount} {group.videoCount === 1 ? "video" : "videos"}
            </h3>
            <ul>
              {group.presets.map((preset) => (
                <li key={preset.id}>
                  <button
                    type="button"
                    class="mv-preset"
                    onClick={() => onApply(preset)}
                    title={preset.name}
                  >
                    <Preview layout={preset} />
                    <span>{preset.name}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </Dialog>
  )
}
