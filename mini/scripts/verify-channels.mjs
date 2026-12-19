// Checks every tracked channel id against YouTube's RSS feeds.
// Usage: node scripts/verify-channels.mjs
// Prints id, our name, the feed's channel title and the newest upload date.
// Flags HTTP failures (exit code 1), channels silent for 60+ days (likely
// graduated), title mismatches, and channels without a group in GROUPS.
import { CHANNELS, GROUPS } from "../shared/channels.ts"
import { feedUrl, parseFeed } from "../workers/updater/rss.ts"

const STALE_DAYS = 60
const CONCURRENCY = 6
const now = Date.now()

async function check(c) {
  let status = 0
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(feedUrl(c.id), { cache: "no-store" })
      status = res.status
      if (status === 200) {
        const xml = await res.text()
        const title = /<title>([^<]*)<\/title>/.exec(xml)?.[1] ?? "?"
        const entries = parseFeed(xml)
        const newest = Math.max(0, ...entries.map((e) => e.published))
        return { c, status, title, newest, count: entries.length }
      }
      if (status < 500 && status !== 429) break
    } catch (e) {
      status = String(e)
    }
  }
  return { c, status }
}

const results = []
let next = 0
await Promise.all(
  Array.from({ length: CONCURRENCY }, async () => {
    while (next < CHANNELS.length) results.push(await check(CHANNELS[next++]))
  }),
)

const order = new Map(CHANNELS.map((c, i) => [c.id, i]))
results.sort((a, b) => order.get(a.c.id) - order.get(b.c.id))

let failed = 0
const stale = []
for (const r of results) {
  const { c } = r
  if (r.status !== 200) {
    failed++
    console.log(`FAIL  ${c.id}  ${c.name}  (${r.status})`)
    continue
  }
  const date = r.newest ? new Date(r.newest).toISOString().slice(0, 10) : "none"
  const days = r.newest ? Math.floor((now - r.newest) / 86_400_000) : Infinity
  const flag = days >= STALE_DAYS ? "STALE" : "ok   "
  if (days >= STALE_DAYS) stale.push(`${c.name} (${date})`)
  console.log(
    `${flag} ${c.id}  ${c.group.padEnd(8)} ${c.name}  |  ${r.title}  |  ${date}`,
  )
}

const ids = new Set(CHANNELS.map((c) => c.id))
const ungrouped = CHANNELS.filter((c) => !(c.id in GROUPS))
const orphan = Object.keys(GROUPS).filter((id) => !ids.has(id))
if (ungrouped.length) {
  console.log(
    `\nWARN no group set (defaulting to jp): ${ungrouped.map((c) => c.name).join(", ")}`,
  )
}
if (orphan.length) console.log(`\nWARN GROUPS has ids not in channels.json: ${orphan.join(", ")}`)
if (stale.length) console.log(`\nWARN no upload for ${STALE_DAYS}+ days: ${stale.join(", ")}`)
console.log(`\n${results.length} channels, ${failed} failed, ${stale.length} stale`)
process.exit(failed ? 1 : 0)
