import {
  LIVE_OBJECT_KEY,
  LIVE_PATH,
  type LiveObjectMetadata,
} from "../shared/live.ts"

/**
 * Only /api/* reaches this worker (static assets are served by Cloudflare
 * without running code), so every request here is paid for. The live file is
 * therefore served from the edge cache and its body is never parsed.
 */
export interface Env {
  ASSETS: Fetcher
  /** Optional so the page can be deployed before R2 is enabled. */
  BUCKET?: R2Bucket
}

const DEFAULT_TTL_S = 60
const MIN_TTL_S = 15
/** A manual refresh is allowed to be at most this far behind R2. */
const MAX_TTL_S = 180
/** Margin for the updater to finish writing before we expect a new file. */
const UPDATER_GRACE_MS = 30_000
/** Internal marker on cached copies so hits can report the time left. */
const EXPIRES_HEADER = "x-mini-expires-at"

const json = (body: unknown, status: number, cacheControl = "no-store") =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": cacheControl,
    },
  })

/**
 * Seconds the file stays fresh: until the updater's next run (plus grace),
 * never longer than MAX_TTL_S, never so short that a late updater turns
 * every request into an R2 read.
 */
function ttlSeconds(metadata: Partial<LiveObjectMetadata> | undefined): number {
  const updatedAt = Number(metadata?.updatedAt)
  const intervalSec = Number(metadata?.intervalSec)
  if (!(updatedAt > 0) || !(intervalSec > 0)) return DEFAULT_TTL_S
  const remaining =
    (updatedAt + intervalSec * 1000 + UPDATER_GRACE_MS - Date.now()) / 1000
  const max = Math.min(Math.max(intervalSec, MIN_TTL_S), MAX_TTL_S)
  return Math.round(Math.min(Math.max(remaining, MIN_TTL_S), max))
}

function respond(
  source: Response,
  request: Request,
  expiresAt: number
): Response {
  const headers = new Headers(source.headers)
  headers.delete(EXPIRES_HEADER)
  const left = Math.max(0, Math.floor((expiresAt - Date.now()) / 1000))
  headers.set("Cache-Control", `public, max-age=${left}`)
  const etag = headers.get("ETag")
  if (etag && request.headers.get("If-None-Match")?.includes(etag)) {
    headers.delete("Content-Type")
    return new Response(null, { status: 304, headers })
  }
  return new Response(request.method === "HEAD" ? null : source.body, {
    status: 200,
    headers,
  })
}

async function serveLive(
  request: Request,
  env: Env,
  ctx: ExecutionContext
): Promise<Response> {
  // A fixed key, so query strings cannot be used to force R2 reads.
  const key = new Request(new URL(request.url).origin + LIVE_PATH)
  const cache = caches.default

  const hit = await cache.match(key)
  if (hit) {
    return respond(hit, request, Number(hit.headers.get(EXPIRES_HEADER)) || 0)
  }

  const object = await env.BUCKET?.get(LIVE_OBJECT_KEY)
  if (!object) return json({ error: "Live data is warming up" }, 503)

  const ttl = ttlSeconds(object.customMetadata)
  const expiresAt = Date.now() + ttl * 1000
  const fresh = new Response(object.body, {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": `public, max-age=${ttl}`,
      ETag: object.httpEtag,
      [EXPIRES_HEADER]: String(expiresAt),
    },
  })
  ctx.waitUntil(cache.put(key, fresh.clone()))
  return respond(fresh, request, expiresAt)
}

export default {
  async fetch(request, env, ctx) {
    const { pathname } = new URL(request.url)
    if (!pathname.startsWith("/api/")) return env.ASSETS.fetch(request)

    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response("Method Not Allowed", {
        status: 405,
        headers: { Allow: "GET, HEAD", "Cache-Control": "no-store" },
      })
    }
    if (pathname === LIVE_PATH) return serveLive(request, env, ctx)
    return json({ error: "Not found" }, 404)
  },
} satisfies ExportedHandler<Env>
