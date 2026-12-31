# API Handoff: Videos and live schedules

## Business Context
Video browsing powers timelines, watch pages, clip discovery, and upcoming/live schedules. v4 reads the same materialized catalog data as v2 and also lists Twitch streams. v3 reads an Elasticsearch projection with cursor pagination and is being retired: use v4 for anything new. A clip's uploader differs from the talents mentioned in it.

## Endpoints
Auth for all routes below: API access gate; no user JWT required. Common failures are in [conventions.md](conventions.md).

| Method/path | Request | Success | Errors/notes |
|---|---|---|---|
| GET `/v4/videos` | Filters below, `platform` | `Video[]` | Cached like v2 |
| GET `/v4/videos/count` | Same filters as `/v4/videos` | `{total:number}` | Cached like the list; see Counting below |
| GET `/v4/videos/:id` | Optional `c=1`, `lang=en` | Full video; optional `comments`, `same_source_clips` | Same as v2, and also finds Twitch ids |
| GET `/v4/live` | Common filters; same defaults as v2 | `Video[]` | 400 if supplied status includes `past`; cached like v2 |
| GET `/v4/live/count` | Same filters and defaults as `/v4/live` | `{total:number}` | 400 if `status` includes `past`; cached like the list |
| GET `/v2/videos` | Filters below | `Video[]`, or `{total,items}` with truthy `paginated` | Server cache up to 180 seconds, refreshed after changes (minimum age 30 seconds) |
| GET `/v2/videos/count` | Same filters as `/v2/videos` | `{total:number}` | Cached like the list; see Counting below |
| GET `/v3/videos` | Filters below plus `nextPage` | `{approximateTotal,items,nextPage?}` | Explicit max-age=180; no route cache |
| GET `/v2/videos/:id` | Optional `c=1`, `lang=en` | Full video; optional `comments`, `same_source_clips` | 404 `Video id <id> not found`; cached until the video changes (180 seconds with `lang`) |
| GET `/v3/videos/:id` | Optional `c=1`, `lang=en` | Indexed full video; optional same additions | 404 `Video id not found`; cached until the video is re-indexed (180 seconds with `lang`) |
| GET `/v2/live` | Common filters; defaults below | v2 list container | 400 if supplied status includes `past`; cache up to 120 seconds, refreshed after status changes (minimum age 20 seconds) |
| GET `/v2/live/count` | Same filters and defaults as `/v2/live` | `{total:number}` | 400 if `status` includes `past`; cached like the list |
| GET `/v3/live` | v3 common filters | v3 list container | 400 on `past`; downstream failures sent with 500; cache up to 120 seconds, refreshed after re-indexing (minimum age 20 seconds) |

Common list query:

| Field | Type/default | Behavior |
|---|---|---|
| `platform` | v4 only; `all` | `youtube` or `twitch` for just one of them |
| `limit`, `offset` | Integer, 25 / 0 | No offset in v3; see global limit caveat |
| `sort`, `order` | `available_at`, `desc` | v2 supports `random`; v3 sorts indexed field plus ID |
| `id`, `status`, `type`, `lang` | Comma-separated strings; lang `all` | IDs, lifecycle, video categories, language filters |
| `channel_id` | String | Uploader ID, distinct from mentions |
| `mentioned_channel_id` | String | Mentioned talent ID |
| `org` | String | Involved organization; v2 `All Vtubers` removes filter |
| `topic` | String; v2 also array | Topic ID; v3 currently builds a single term filter |
| `from`, `to` | Date strings | Available-at range; v2 upper bound inclusive, v3 exclusive |
| `max_upcoming_hours` | Number | Upcoming horizon; live items survive horizon |
| `include` | Comma string or array | Adds optional fields; see below |
| `paginated` | Truthy query value, v2 only (v4 ignores it) | SQL total can serialize as string; literal query `false` is also truthy |
| `include_external_channels`, `filter_hidden`, `analyzed` | v2 truthiness-based flags | GET strings are not uniformly converted to booleans; default external=true, hidden filtering=false |
| `nextPage` | Opaque v3 string | Send unchanged and URL-encode; reset when filters/sort change |

`include`: `mentions`, `clips`, `simulcasts`, `live_info`, `sources`, `refers`, `description`, `songs`; v2 also supports `channel_stats`. Detail routes enable their supported includes automatically. Recommendations are disabled, so do not expect `recommendations`.

Example v2 request: `GET /v2/videos?type=clip&lang=en&limit=25&offset=0&include=mentions,sources&paginated=1`.

Illustrative v3 list:

```json
{"approximateTotal":1,"items":[{"id":"abcdefghijk","title":"Live concert","type":"stream","status":"live","channel":{"id":"UC_example","name":"Example talent"},"available_at":1791504000000}]}
```

## v4

v4 runs the same queries as v2, so everything this document says about v2 filters, defaults and hidden videos applies to it. The differences:

- Twitch streams are included. Their ids look like `tw:<login>:<stream id>`; URL-encode them in paths. The stream id is not a VOD id, so link to `https://www.twitch.tv/<login>`.
- Twitch streams are only listed while they are live. They have no `live_viewers`, `duration` or `start_scheduled`, and the video is deleted when the stream ends, so its detail then returns 404.
- Lists are always plain arrays. Fetch totals from `/count`.

Moving from v3:

| v3 | v4 |
|---|---|
| GET `/v3/live`, `/v3/videos` | Same paths in v4. Read the array itself instead of `items`, and page with `offset` instead of `nextPage`: a page shorter than `limit` is the last. Videos can repeat between pages when new ones appear, so drop repeated ids |
| GET `/v3/videos/:id` | GET `/v4/videos/:id` |
| POST `/v3/search/videoSearch` | GET `/v4/search/videos`, see [search-and-comments.md](search-and-comments.md#v4-video-search) |
| GET `/v3/search/autocomplete` | GET `/v4/search/autocomplete`, same contract |
| POST `/v3/smart/*`, `/v3/mentions/*` | Same paths and contracts in v4, see [curation.md](curation.md) |
| PUT `/v3/videos/:id/script` | Not in v4 yet |

Hidden channels never show up in v4 live, and lists that aren't limited to an org or channel leave out clips that mention nobody. v3 returned both.

## Counting

The v2 and v4 SQL video lists have a matching `/count` route, so a client can fetch the total once instead of on every page. v3 and the list responses are unchanged.

| List | Count |
|---|---|
| GET `/v2/videos`, `/v4/videos` | GET `/v2/videos/count`, `/v4/videos/count` |
| GET `/v2/live`, `/v4/live` | GET `/v2/live/count`, `/v4/live/count` |
| GET `/v2/channels/:id/videos` (also `clips`, `collabs`) | See [channels.md](channels.md) |
| GET `/v2/users/videos` | See [auth-and-favorites.md](auth-and-favorites.md) |
| POST `/v2/search/videoSearch`, `commentSearch` | See [search-and-comments.md](search-and-comments.md) |

1. Call the count route with the same filters as the list.
2. Page the list **without** `paginated`. It returns a plain array and runs no count query. `paginated=false` still counts, so omit the field.
3. Fetch the count again only when filters change or the list is refreshed.

- The response is `{"total":123}`, with `total` always a number. The list's own `paginated` container can return it as a string.
- `limit`, `offset` and `paginated` do not change the total. Leave them out so all pages share one cache entry.
- Count and list are cached separately, so they can briefly disagree after a change. Stop paging on a short or empty page rather than trusting the total.

## Data Models / DTOs
Use `Video` and `VideoRef` from [conventions.md](conventions.md).

```typescript
type V2List = Video[] | { total: number | string; items: Video[] };
interface V3List { approximateTotal?: number; items: Video[]; nextPage?: string }
interface VideoDetail extends Video {
  comments?: { comment_key: string; message: string }[];
  same_source_clips?: Video[];
  involved?: { vtubers: string[]; orgs: string[] }; // index projection
}
```

## Business Logic & Edge Cases
- v2 live defaults: status `live,upcoming`, type `stream`, ascending available time, horizon 48 hours, limit 9999, hidden channel excluded. User filters override defaults; `live_info` is always included.
- v3 live defaults similarly, but limit 5000 and no corresponding forced hidden filter. v3 is not a drop-in replacement for v2.
- v2 broad catalog results suppress clips lacking mentions or marked with hidden language; clip-only lists exclude members-only clips. Targeted ID/channel/org paths have different suppression behavior.
- `c=1` adds at most 200 saved timestamp comments. A clip detail with `lang` and sources can add up to 24 clips from the same source videos.
- Placeholder metadata is flattened into v2 list fields, using metadata name as title. v3 returns its indexed projection. These IDs can be generated catalog IDs rather than YouTube IDs.
- v3 cursor generation compares total to current page length, not cumulative consumed count. A nonempty `nextPage` is not a guarantee of another nonempty page; stop on empty items and guard repeated cursors.
- v3's uploader filter currently supplies a scalar to an indexed `terms` query, and array topic filters are not consistently supported. Treat those filter combinations as requiring integration verification/backend correction.

## Integration Notes
Fetch the list, then detail only for selected items. Keep previous live cards visible while refreshing and distinguish missing schedules from ended streams. Polling live routes faster than every 20-30 seconds returns the same cached list. Chat/video socket updates are in [translations.md](translations.md). Re-fetch after editor mutations; detail routes reflect them within a few seconds, lists after their minimum age.

## Test Scenarios
1. Empty list and detail 404 render independently.
2. v2 paginated and plain arrays normalize correctly; v3 cursor is retained unchanged.
3. `status=past` on live returns 400.
4. Placeholder without YouTube link does not launch an invalid YouTube player.
5. Detail `c=1` and language-specific related clips handle absent arrays.
6. A `/count` total matches the `paginated` total for the same filters.
7. A Twitch stream is in v4 live but not in v2 live, and disappears once it ends.
