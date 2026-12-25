#!/usr/bin/env node
/**
 * Deletes translation keys from every non-English locale so they get
 * backfilled from the current English text.
 *
 *   npm run keypurge -- <key> [<key> ...]
 *
 * A key that names a section purges everything under it. Nothing is written
 * unless every key is valid.
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { isMap, isSeq, parseDocument } from "yaml"

const LOCALES_DIR = join("src", "locales")
const BUNDLES = ["ui.yml", "seo.yml"]
const SOURCE = "en"

function loadCatalogs() {
  return readdirSync(LOCALES_DIR).flatMap((locale) =>
    BUNDLES.map((bundle) => join(LOCALES_DIR, locale, bundle))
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

const indexOfKey = (map, name) =>
  map.items.findIndex((pair) => String(pair.key) === name)

function hasKey(root, key) {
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
function removeKey(map, [name, ...rest]) {
  const index = indexOfKey(map, name)
  if (rest.length) {
    const child = map.items[index].value
    removeKey(child, rest)
    if (child.items.length) return
  }
  map.items.splice(index, 1)
}

function main() {
  const keys = [...new Set(process.argv.slice(2))]
  if (!keys.length) {
    throw new Error("Usage: npm run keypurge -- <key> [<key> ...]")
  }

  const catalogs = loadCatalogs()
  const found = new Map(
    keys.map((key) => [
      key,
      catalogs.filter(({ doc }) => hasKey(doc.contents, key)),
    ])
  )
  const unknown = keys.filter((key) => !found.get(key).length)
  if (unknown.length) {
    throw new Error(
      `No such key, nothing was changed:\n  ${unknown.join("\n  ")}`
    )
  }

  const changed = new Set()
  for (const [key, matches] of found) {
    const targets = matches.filter(({ locale }) => locale !== SOURCE)
    for (const catalog of targets) {
      // An overlapping key may have already removed this one.
      if (hasKey(catalog.doc.contents, key)) {
        removeKey(catalog.doc.contents, key.split("."))
      }
      changed.add(catalog)
    }
    const note =
      targets.length === matches.length
        ? " (not in English, so it will not be backfilled)"
        : ""
    console.log(`${key}: purged from ${targets.length} locales${note}`)
  }

  // Any other line width rewraps every long message in the file.
  for (const { path, doc } of changed) {
    writeFileSync(path, doc.toString({ lineWidth: 0 }))
  }
}

try {
  main()
} catch (err) {
  console.error(err.message)
  process.exitCode = 1
}
