# holodex-mini

A stand-alone, temporary Holodex for when the main backend is unreachable: a
hololive **live now / upcoming** page and a **multiview**, on Cloudflare
Workers + R2. It shares no code with the v4 app in `../src` and has its own
`package.json`. Root lint ignores this folder.

```
 YouTube RSS (free) ─┐
 YouTube Data API ───┤  holodex-mini-updater   (cron */5, no public URL)
  videos.list 1u/50  ┘        │ writes
                              ▼
                     R2 bucket "holodex-mini"
                       live.json  (public data)   state.json (private)
                              │ reads (edge-cached until the next update)
                              ▼
 browser ── temp.holodex.net ── holodex-mini   (static SPA + GET /api/live.json)
```

- `channels.json`: the channels to track (`channel_id`, `name_en`, `name_jp`).
  Edit it and redeploy the updater; branch grouping lives in
  `shared/channels.ts`.
- `shared/live.ts`: the `live.json` contract, the only data endpoint.
- `workers/updater/`: cron worker. Rotates through channel RSS feeds within a
  per-run fetch budget, checks candidate videos with `videos.list`, writes
  `live.json`.
- `workers/site.ts`: serves `/api/live.json` from R2 through the edge cache.
  Everything else is static assets, which never run the worker.
- `src/`: the Preact SPA (`/`, `/multiview/<layout>`, `/watch/<id>`).
  Multiview permalinks use the same format as v4.

## First deploy (dry run on temp.holodex.net)

Prerequisites: R2 is enabled on the account pinned as `account_id` in both
wrangler configs (the one that holds the `holodex.net` zone), and nothing else
already uses the `temp.holodex.net` DNS name.

```sh
cd mini
npm install                      # wrangler is a local devDependency
npx wrangler login
npm run setup:bucket             # creates the R2 bucket "holodex-mini"

# .env holds GOOGLE_API_KEY=<one or more YouTube Data API v3 keys, comma
# separated>. Each key has 10k units/day; the updater needs roughly 1-3k.
# --secrets-file uploads it as a secret with the deploy (it is never a var).
npx wrangler deploy -c wrangler.updater.jsonc --secrets-file .env

npm run deploy:site              # builds the SPA, binds temp.holodex.net
```

Later updater deploys can use `npm run deploy:updater`; secrets persist.

Check it:

```sh
npx wrangler tail holodex-mini-updater      # one summary line per run
curl -s https://temp.holodex.net/api/live.json | head -c 400
```

Before the first cron run, `/api/live.json` returns 503 ("warming up"). It
takes about two runs (10 min on the free plan) to read every channel's feed
once. Live streams appear as soon as their channel's feed has been read.

## Local development

```sh
echo "GOOGLE_API_KEY=your-key" > .env   # gitignored; .dev.vars also works

# Terminal 1: run the updater against local R2 and trigger it by hand
npm run dev:updater
curl "http://localhost:8788/__scheduled?cron=*/5+*+*+*+*"

# Terminal 2: the site worker on :8787 (shares the same local R2 state)
npm run dev:site

# Optional terminal 3: Vite with hot reload on :5173, proxying /api to :8787
npm run dev
```

Checks: `npm run typecheck`, `npm test`, `npm run build`.

## Cost

Built to fit Cloudflare's free allowances:

| Piece | Usage |
| --- | --- |
| Updater | 288 runs/day, at most `SUBREQUEST_BUDGET` (45) fetches each |
| YouTube API | ~1-3k of 10k units/day per key (no `search.list`) |
| R2 writes | 2 per run, ~17k/month (free: 1M) |
| R2 reads | about 1 per edge location per 5 min (free: 10M/month) |
| Static assets | free and unmetered, never run the worker |
| `/api/live.json` | 1 worker request per open, visible tab per ~5 min |

The only cost that grows with traffic is the worker request for
`/api/live.json`. Workers Free allows 100k requests/day, which is about 350
tabs kept open all day. With heavy traffic, either:

- use Workers Paid ($5/mo, 10M requests included, then $0.30/M), or
- serve the file without a worker: attach a custom domain to the R2 bucket
  (e.g. `temp-data.holodex.net`), add a Cache Rule making it eligible for cache
  and a CORS rule for `https://temp.holodex.net`, then rebuild with
  `VITE_LIVE_URL=https://temp-data.holodex.net/live.json npm run deploy:site`.
  Cached hits then cost nothing.

On Workers Paid, raise `SUBREQUEST_BUDGET` in `wrangler.updater.jsonc` (e.g. to
`500`) so every channel's feed is read on every run.

## Tearing down

```sh
npx wrangler delete -c wrangler.site.jsonc
npx wrangler delete -c wrangler.updater.jsonc
npx wrangler r2 object delete holodex-mini/live.json --remote
npx wrangler r2 object delete holodex-mini/state.json --remote
npx wrangler r2 bucket delete holodex-mini
```

## Serving holodex.net during an outage

Scheduled use: database maintenance on 2026-12-19, 1 PM to 5 PM PT (21:00 to
01:00 UTC). The window lives in `src/lib/maintenance.ts` and is shown to
visitors in their local time. Redeploy as in "First deploy" to bring the
workers back, and roll back afterwards.

To take over holodex.net, add zone routes to `routes` in `wrangler.site.jsonc`
next to the `temp.holodex.net` custom domain, then `npm run deploy:site`.
Routes intercept requests at Cloudflare's edge before they reach the origin,
so DNS records and every other zone setting are untouched.

The routes are a whitelist of exactly what this site uses. Everything else,
notably the real API (`/api/v2/...`) that third-party clients keep calling,
never reaches the worker: Cloudflare answers from the dead origin (522) at no
cost to us. Only `/api/live.json` runs worker code; the other routed paths are
static assets, which are free. If the site gains a path or a root-level file,
add a route for it on both hostnames.

```jsonc
{ "pattern": "holodex.net/", "zone_name": "holodex.net" },
{ "pattern": "holodex.net/multiview*", "zone_name": "holodex.net" },
{ "pattern": "holodex.net/watch/*", "zone_name": "holodex.net" },
{ "pattern": "holodex.net/assets/*", "zone_name": "holodex.net" },
{ "pattern": "holodex.net/api/live.json", "zone_name": "holodex.net" },
{ "pattern": "holodex.net/favicon*", "zone_name": "holodex.net" },
{ "pattern": "holodex.net/apple-touch-icon*", "zone_name": "holodex.net" },
{ "pattern": "holodex.net/logo.svg", "zone_name": "holodex.net" },
{ "pattern": "holodex.net/robots.txt", "zone_name": "holodex.net" },
{ "pattern": "holodex.net/sw.js", "zone_name": "holodex.net" },
{ "pattern": "holodex.net/service-worker.js", "zone_name": "holodex.net" },
// ...and the same eleven again with "www.holodex.net/..." patterns
```

- `public/sw.js` and `public/service-worker.js` are stand-ins for the real
  PWA service worker. Browsers that had the real one installed fetch these on
  their next visit, then clear the old caches, unregister and reload into this
  page.
- `noindex` is sent only on temp.holodex.net (`public/_headers`), so search
  engines don't drop holodex.net pages during the outage.
- The zone caches HTML at the edge (responses show `CF-Cache-Status: HIT`).
  After redeploying a changed page, purge `https://holodex.net/` and
  `https://www.holodex.net/` (Caching → Configuration → Custom Purge) so the
  edge doesn't keep serving the previous `index.html`.

Note: redeploying with only the temp custom domain does NOT remove the zone
routes (wrangler only rewrites routes when the config lists at least one).

### Rollback when the real site is back

1. Delete both workers: `npx wrangler delete -c wrangler.site.jsonc --force`
   and the same for `wrangler.updater.jsonc`. This drops every route and the
   temp custom domain; requests go back to the origin through the unchanged
   DNS records immediately. (To keep temp.holodex.net instead, delete only the
   holodex.net routes in the dashboard under the worker's Domains & Routes.)
2. Dashboard → holodex.net → Caching → Configuration → Purge Everything, so
   edge-cached copies of the temporary page (and its `sw.js`) are dropped.
3. Remove the zone routes from `wrangler.site.jsonc` so a later deploy
   doesn't re-add them.
4. Check `https://holodex.net/` shows the real site. Visitors pick up the real
   `sw.js` again on their next visit.
