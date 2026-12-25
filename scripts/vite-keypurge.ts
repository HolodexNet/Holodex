import { execFileSync } from "node:child_process"
import { readFileSync } from "node:fs"
import { basename, relative, resolve } from "node:path"
import type { Plugin } from "vite"
import { parse } from "yaml"

import {
  changedKeys,
  isMessages,
  loadCatalogs,
  LOCALES_DIR,
  purgeKeys,
  SOURCE,
  type Messages,
} from "./keypurge-core.ts"

const BUNDLE = "ui.yml"
const SETTLE_MS = 300

function read(path: string): string | null {
  try {
    return readFileSync(path, "utf8")
  } catch {
    return null
  }
}

/** Null while the file is missing, half written or invalid. */
function parseMessages(text: string | null): Messages | null {
  try {
    const messages: unknown = parse(text ?? "")
    return isMessages(messages) ? messages : null
  } catch {
    return null
  }
}

function matchesHead(text: string): boolean {
  try {
    const path = `./${LOCALES_DIR}/${SOURCE}/${BUNDLE}`.replaceAll("\\", "/")
    const head = execFileSync("git", ["show", `HEAD:${path}`], {
      encoding: "utf8",
      maxBuffer: 1 << 26,
      stdio: ["ignore", "pipe", "ignore"],
    })
    return head.replaceAll("\r\n", "\n") === text.replaceAll("\r\n", "\n")
  } catch {
    return false
  }
}

/**
 * Purges the other locales' translation of a message when its English text is
 * edited. Checkouts, pulls and stashes also rewrite the English file, but bring
 * matching translations with them, so those are left alone.
 */
export function keypurge(): Plugin {
  return {
    name: "holodex-keypurge",
    apply: "serve",
    configureServer({ watcher, config: { logger } }) {
      const source = resolve(LOCALES_DIR, SOURCE, BUNDLE)
      const touched = new Set<string>()
      const ownWrites = new Map<string, string>()
      let baseline = parseMessages(read(source))
      let timer: NodeJS.Timeout | undefined

      function flush() {
        const text = read(source)
        const next = parseMessages(text)
        // Keeps `touched`, so resolving a merge conflict still counts as bulk.
        if (text === null || !next) return
        const others = [...touched].filter((path) => path !== source)
        touched.clear()
        const keys = baseline ? changedKeys(baseline, next) : []
        baseline = next
        if (!keys.length) return

        const isBulkUpdate = others.some(
          (path) => read(path) !== ownWrites.get(path)
        )
        if (isBulkUpdate || matchesHead(text)) {
          const hint =
            keys.length <= 10
              ? `. To purge: npm run keypurge -- ${keys.join(" ")}`
              : ""
          logger.info(
            `[keypurge] ${keys.length} English messages changed by git or a bulk update, not purging${hint}`,
            { timestamp: true }
          )
          return
        }

        const { counts, written } = purgeKeys(loadCatalogs([BUNDLE]), keys)
        for (const [path, output] of written) {
          ownWrites.set(resolve(path), output)
        }
        for (const [key, count] of counts) {
          if (!count) continue
          logger.info(`[keypurge] ${key}: purged from ${count} locales`, {
            timestamp: true,
          })
        }
      }

      // bundledDev leaves the project root out of Vite's own watcher.
      watcher.add(resolve(LOCALES_DIR))
      watcher.on("all", (_event, file) => {
        const path = resolve(file)
        if (basename(path) !== BUNDLE) return
        if (relative(LOCALES_DIR, path).startsWith("..")) return
        touched.add(path)
        clearTimeout(timer)
        timer = setTimeout(() => {
          try {
            flush()
          } catch (err) {
            logger.error(`[keypurge] ${(err as Error).message}`)
          }
        }, SETTLE_MS)
      })
    },
  }
}
