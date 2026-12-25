/** Shared by the `keypurge` command and the dev server plugin. */
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { isDeepStrictEqual } from "node:util"
import { isMap, isSeq, parseDocument, type Document, type YAMLMap } from "yaml"

export const LOCALES_DIR = join("src", "locales")
export const SOURCE = "en"

export interface Catalog {
  locale: string
  path: string
  doc: Document
}

export function loadCatalogs(bundles: string[]): Catalog[] {
  return readdirSync(LOCALES_DIR).flatMap((locale) =>
    bundles
      .map((bundle) => join(LOCALES_DIR, locale, bundle))
      .filter((path) => existsSync(path))
      .map((path) => {
        const doc = parseDocument(readFileSync(path, "utf8"))
        if (doc.errors.length) {
          throw new Error(`${path}: ${doc.errors[0].message}`)
        }
        return { locale, path, doc }
      })
  )
}

const indexOfKey = (map: YAMLMap, name: string) =>
  map.items.findIndex((pair) => String(pair.key) === name)

export function hasKey(root: unknown, key: string): boolean {
  let node = root
  const parts = key.split(".")
  for (const [depth, name] of parts.entries()) {
    if (isSeq(node)) {
      const list = parts.slice(0, depth).join(".")
      throw new Error(`${key} is a list item; purge the whole list: ${list}`)
    }
    if (!isMap(node)) return false
    const index = indexOfKey(node, name)
    if (index < 0) return false
    node = node.items[index].value
  }
  return true
}

/** Also drops parents left empty, which would otherwise serialize as `{}`. */
function removeKey(map: YAMLMap, [name, ...rest]: string[]) {
  const index = indexOfKey(map, name)
  if (rest.length) {
    const child = map.items[index].value as YAMLMap
    removeKey(child, rest)
    if (child.items.length) return
  }
  map.items.splice(index, 1)
}

/** Skips English. Returns the files written, and how many had each key. */
export function purgeKeys(catalogs: Catalog[], keys: string[]) {
  const counts = new Map(keys.map((key) => [key, 0]))
  const written = new Map<string, string>()
  for (const { locale, path, doc } of catalogs) {
    if (locale === SOURCE) continue
    const present = keys.filter((key) => hasKey(doc.contents, key))
    if (!present.length) continue
    for (const key of present) {
      counts.set(key, counts.get(key)! + 1)
      // An overlapping key may have already removed this one.
      if (hasKey(doc.contents, key)) {
        removeKey(doc.contents as YAMLMap, key.split("."))
      }
    }
    // Any other line width rewraps every long message in the file.
    written.set(path, doc.toString({ lineWidth: 0 }))
  }
  for (const [path, text] of written) writeFileSync(path, text)
  return { counts, written }
}

export type Messages = Record<string, unknown>

export const isMessages = (value: unknown): value is Messages =>
  typeof value === "object" && value !== null && !Array.isArray(value)

/** Keys in both trees whose text differs. Lists count as a single message. */
export function changedKeys(
  before: Messages,
  after: Messages,
  prefix = ""
): string[] {
  return Object.keys(before).flatMap((name) => {
    if (!Object.hasOwn(after, name)) return []
    const [a, b] = [before[name], after[name]]
    if (isMessages(a) && isMessages(b)) {
      return changedKeys(a, b, `${prefix}${name}.`)
    }
    return isDeepStrictEqual(a, b) ? [] : [prefix + name]
  })
}
