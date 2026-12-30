import { readFileSync } from "node:fs"
import { join } from "node:path"
import { normalizePath, type Plugin } from "vite"
import { parse } from "yaml"

import { SOURCE } from "./keypurge-core.ts"
import {
  findUsage,
  lazyImports,
  pickMessages,
  resolveImport,
  type Messages,
  type Usage,
} from "./messages-core.ts"

const SRC = normalizePath(join(import.meta.dirname, "../src"))
const ENTRY = `${SRC}/main.tsx`
const ENGLISH = `${SRC}/locales/${SOURCE}/ui.yml`

/**
 * Exposes the locale files, which are YAML for Crowdin, as modules.
 *
 * A build leaves out the messages no code uses and fills in the ones a language
 * lacks from English. It also splits every file in two: `ui.yml` has what the
 * main chunk uses and `ui.yml?rest` what only lazily loaded code does. Each
 * `import()` of such code is wrapped to load `?rest` alongside it. In
 * development `ui.yml` is the whole file.
 */
export function messages(): Plugin {
  const files = new Map<string, string | null>()
  const read = (path: string) => {
    if (!files.has(path)) {
      let code: string | null = null
      try {
        code = readFileSync(path, "utf8")
      } catch {
        // Not a file, so not what the import refers to.
      }
      files.set(path, code)
    }
    return files.get(path)!
  }
  let building = false
  let english: Messages
  let usage: Usage

  return {
    name: "holodex-messages",
    enforce: "pre",
    config(_, { command }) {
      building = command === "build"
    },
    buildStart() {
      if (!building) return
      files.clear()
      english = parse(read(ENGLISH)!)
      usage = findUsage({ entry: ENTRY, src: SRC, messages: english, read })
    },
    transform(code, id) {
      const [path, query] = normalizePath(id).split("?")
      const rest = query === "rest"

      if (path.endsWith(".yml")) {
        let content = rest && !building ? {} : (parse(code) as Messages)
        if (building && path.endsWith("/ui.yml"))
          content = pickMessages(rest ? usage.rest : usage.core, [
            content,
            english,
          ])
        return {
          code: `export default ${JSON.stringify(content)}`,
          map: null,
        }
      }

      if (!building || !path.startsWith(SRC) || !/\.tsx?$/.test(path)) return
      const wrapped = lazyImports(path, code).filter(({ specifier }) => {
        const target = resolveImport(specifier, path, SRC, read)
        return target !== null && usage.needsRest(target)
      })
      if (!wrapped.length) return
      let output = code
      for (const { start, end } of wrapped.reverse())
        output = `${output.slice(0, start)}withMessages(${output.slice(start, end)})${output.slice(end)}`
      return {
        code: `${output}\nimport { withMessages } from "@/lib/i18n"\n`,
        map: null,
      }
    },
  }
}
