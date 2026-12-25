import { useDeferredValue, useEffect, useMemo, useState } from "react"
import { TFIDFVectoria } from "vectoriadb/browser"
import { toast } from "sonner"

import * as icons from "@/components/icons"
import { PageShell } from "@/components/layout/page-shell"
import { Input } from "@/components/ui/input"

type IconMeta = { id: string; name: string }

/** Kebab-case file-style name: "ArrowUUpLeftIcon" -> "arrow-u-up-left". */
function kebab(exportName: string) {
  return exportName
    .replace(/Icon$/, "")
    .replace(/([a-z0-9])([A-Z])/g, "$1-$2")
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1-$2")
    .toLowerCase()
}

/**
 * Words plus padded character trigrams, so a typo such as "yotube" still
 * shares terms with "youtube" without needing an embedding model.
 */
function fuzzyTokenize(text: string) {
  const out: string[] = []
  for (const word of text.toLowerCase().split(/[^a-z0-9]+/)) {
    if (!word) continue
    out.push(word)
    const padded = `^${word}$`
    for (let i = 0; i + 3 <= padded.length; i++) {
      out.push(`~${padded.slice(i, i + 3)}`)
    }
  }
  return out
}

const entries = Object.entries(icons)
  .filter(([key]) => key.endsWith("Icon"))
  .map(([key, Component]) => ({
    key,
    Component: Component as React.ComponentType<{ size?: number }>,
    name: kebab(key),
    vector: null as Float32Array | null,
  }))
  .sort((a, b) => a.name.localeCompare(b.name))

console.log(`[icons] module evaluated, ${entries.length} icons found`)

const db = new TFIDFVectoria<IconMeta>({
  scoring: "bm25",
  tokenizer: fuzzyTokenize,
  defaultSimilarityThreshold: 0,
  defaultTopK: entries.length,
})
db.addDocuments(
  entries.map((e) => ({
    id: e.key,
    text: e.name.replace(/-/g, " "),
    metadata: { id: e.key, name: e.name },
  }))
)

type Engine = typeof import("@ternlight/mini")
type Status =
  | { phase: "loading" }
  | { phase: "embedding"; done: number }
  | { phase: "ready"; engine: Engine }
  | { phase: "error"; message: string }

/**
 * Loads the wasm engine and embeds every icon name, logging each stage. This
 * is imported lazily so a stalled wasm load shows up here instead of hanging
 * the whole page.
 */
async function buildIndex(onStatus: (s: Status) => void) {
  const log = (...a: unknown[]) => console.log("[icons]", ...a)
  const t0 = performance.now()
  log("loading @ternlight/mini wasm...")
  const engine = await import("@ternlight/mini")
  log(
    `wasm ready in ${Math.round(performance.now() - t0)}ms`,
    engine.engineInfo()
  )
  for (let i = 0; i < entries.length; i++) {
    entries[i].vector ??= engine.embed(
      "icon: " + entries[i].name.replace(/-/g, " ")
    )
    if (i % 10 === 9 || i === entries.length - 1) {
      log(`embedded ${i + 1}/${entries.length}`)
      onStatus({ phase: "embedding", done: i + 1 })
      // Yield so the progress text can paint.
      await new Promise((r) => setTimeout(r))
    }
  }
  log(`index built in ${Math.round(performance.now() - t0)}ms`)
  onStatus({ phase: "ready", engine })
}

console.log("[icons] lexical (vectoriadb) index built")

/** Dev-only gallery of every icon in `components/icons` with fuzzy search. */
export default function DevIconsPage() {
  const [query, setQuery] = useState("")
  const deferred = useDeferredValue(query.trim())
  const [status, setStatus] = useState<Status>({ phase: "loading" })

  useEffect(() => {
    buildIndex(setStatus).catch((err) => {
      console.error("[icons] failed to build index", err)
      setStatus({ phase: "error", message: String(err) })
    })
  }, [])

  const shown = useMemo(() => {
    if (!deferred) return entries
    const lexical = new Map(
      db
        .search(deferred, { topK: entries.length, threshold: 0 })
        .map((r) => [r.id, r.score])
    )
    const top = Math.max(0, ...lexical.values())
    const engine = status.phase === "ready" ? status.engine : null
    const q = engine?.embed(`icon: ${deferred}`)
    return entries
      .map((e) => {
        const lex = top > 0 ? (lexical.get(e.key) ?? 0) / top : 0
        const sem = engine && q && e.vector ? engine.cosineSim(q, e.vector) : 0
        console.log("Semantic similarity:", sem, e.vector)
        // Meaning finds related icons, trigram matching rescues typos.
        return { e, score: sem + 0.5 * lex, lex }
      })
      .filter((r) => r.lex > 0.2 || r.score > 0.2)
      .sort((a, b) => b.score - a.score)
      .map((r) => r.e)
  }, [deferred, status])

  return (
    <PageShell width="6xl" className="gap-4">
      <h1 className="text-2xl font-semibold">Icons</h1>
      <Input
        autoFocus
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder={`Search ${entries.length} icons by name or meaning`}
      />
      <p className="text-sm text-muted-foreground">
        {status.phase === "loading" && "Loading semantic engine� "}
        {status.phase === "embedding" &&
          `Embedding icons ${status.done}/${entries.length}� `}
        {status.phase === "error" &&
          `Semantic search unavailable (${status.message}); name search only. `}
        {shown.length} of {entries.length}. Click an icon to copy its import
        name.
      </p>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(7.5rem,1fr))] gap-2">
        {shown.map(({ key, Component, name }) => (
          <button
            key={key}
            type="button"
            title={key}
            onClick={() => {
              void navigator.clipboard?.writeText(key)
              toast.success(`Copied ${key}`)
            }}
            className="flex flex-col items-center gap-2 rounded-xl border p-3 text-center transition-colors hover:bg-accent"
          >
            <Component size={28} />
            <span className="w-full truncate text-xs text-muted-foreground">
              {name}
            </span>
          </button>
        ))}
      </div>
      {shown.length === 0 && (
        <p className="py-8 text-center text-muted-foreground">
          No matching icons.
        </p>
      )}
    </PageShell>
  )
}
