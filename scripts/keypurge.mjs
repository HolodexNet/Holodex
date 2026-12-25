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
import { hasKey, loadCatalogs, purgeKeys, SOURCE } from "./keypurge-core.ts"

function main() {
  const keys = [...new Set(process.argv.slice(2))]
  if (!keys.length) {
    throw new Error("Usage: npm run keypurge -- <key> [<key> ...]")
  }

  const catalogs = loadCatalogs(["ui.yml", "seo.yml"])
  const english = catalogs.filter(({ locale }) => locale === SOURCE)
  const existsIn = (list, key) =>
    list.some(({ doc }) => hasKey(doc.contents, key))

  const unknown = keys.filter((key) => !existsIn(catalogs, key))
  if (unknown.length) {
    throw new Error(
      `No such key, nothing was changed:\n  ${unknown.join("\n  ")}`
    )
  }

  for (const [key, count] of purgeKeys(catalogs, keys).counts) {
    const note = existsIn(english, key)
      ? ""
      : " (not in English, so it will not be backfilled)"
    console.log(`${key}: purged from ${count} locales${note}`)
  }
}

try {
  main()
} catch (err) {
  console.error(err.message)
  process.exitCode = 1
}
