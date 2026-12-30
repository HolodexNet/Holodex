import { cn } from "cn"

import { useTlSubtitles } from "@/stores/tldex"

/** Translations laid over the video, fed by a TL panel serving this stream. */
export function Subtitles({
  videoId,
  className,
}: {
  videoId: string
  className?: string
}) {
  const lines = useTlSubtitles((s) => s.byVideo[videoId])
  if (!lines?.length) return null
  return (
    <div
      className={cn(
        "pointer-events-none absolute inset-x-[5%] bottom-[min(48px,10%)] flex flex-col items-center gap-0.5 text-center text-lg text-white",
        className
      )}
    >
      {lines.map((line) => (
        <div key={line.key}>
          {!line.is_tl && (
            <div
              className={cn(
                "mb-[-0.3rem] w-fit bg-black/75 px-2 text-base",
                line.is_owner ? "text-primary" : "text-complement"
              )}
            >
              {line.name}:
            </div>
          )}
          <span className="bg-black/75 box-decoration-clone px-2 whitespace-pre-wrap">
            {line.tokens.map((token, index) =>
              token.kind === "text" ? (
                <span key={index}>{token.text}</span>
              ) : (
                <img
                  key={index}
                  src={token.src}
                  alt={token.alt}
                  className="inline h-[1.3em] w-auto align-middle"
                />
              )
            )}
          </span>
        </div>
      ))}
    </div>
  )
}
