# API Handoff: Search and saved comments

## Business Context
Search finds catalog videos, talent channels, and saved timestamp comments. Saved comments are curated/crawled YouTube comments, separate from live chat translations. v3 video search exposes an Elasticsearch result rather than the v3 browsing list container.

## Endpoints
All require API access. Optional JWT is attached only to v2 video/comment search; invalid supplied JWT fails 401.

| Method/path | Request | Success | Notes/errors |
|---|---|---|---|
| POST `/v2/search/videoSearch` | `V2Search` | `Video[]` or `{total:number,items:Video[]}` | `paginated` controls container |
| POST `/v2/search/commentSearch` | V2Search filters plus required `comment:string[]` | Video results with `comments` array, or `{total,items}` | Only comment[0] is used for text matching; conditions are ignored |
| POST `/v2/search/videoSearch/count` | `V2Search`; `paginated`, `offset`, `limit` ignored | `{total:number}` | Not cached |
| POST `/v2/search/commentSearch/count` | Same body as `commentSearch`, including `comment:string[]` | `{total:number}` | Counts matching comments, not distinct videos; not cached |
| POST `/v2/search/channelSearch` | `{queryText,type?,limit?:30,offset?:0}` | `[{id,name,english_name}]` | Sorted subscriber count descending |
| GET `/v2/search/autocomplete` | `q` string | `[{type,value,text}]` | Up to 30 results |
| POST `/v3/search/videoSearch` | `V3Search` | Raw search response: `hits`, `aggregations`, `took`, etc. | limit>50 throws ordinary Error → 500 |
| GET `/v4/search/autocomplete`, `/v3/search/autocomplete` | `q`, `n` default 5, `t` optional | `{vtuber?:[],topic?:[],any_channel?:[]}` | Default keys vtuber + topic; `t` selects one key |
| POST `/v2/videos/es` | NDJSON multi-search body | Raw multi-search response stream | Preserve final newline and Content-Type |
| POST `/v2/videos/es/search` | `{query,options}` Search UI connector state/config | Connector result | Backend caps generated size at 24 |
| POST `/v2/videos/es/autocomplete` | `{query,options}` | Connector autocomplete result | Connector-defined contract |
| GET `/v2/videos/:id/comments` | `limit=25`, `offset=0` | `[{comment_key,message}]` | Cache 300 seconds; unknown video can return empty |
| GET `/v2/comments/search` | Required `q`, `limit=25`, `offset=0` | `[{video_id,comment_key,message}]` | 400 `Missing query paramter (q)` |
| GET `/v2/comments/renew/:videoId` | Required JWT | Numeric uploaded comment count | 400 plain text for throttle, non-stream, or crawl failure |

## v4 video search

Replaces `POST /v3/search/videoSearch`, without Elasticsearch. Autocomplete is in v4 too, with the same contract as in v3.

| Method/path | Request | Success | Notes |
|---|---|---|---|
| GET `/v4/search/videos` | Filters, `sort`, `limit`, `offset` | `Video[]` | Cached for 60 seconds. Malformed parameters return 400 |
| GET `/v4/search/videos/count` | The same filters. `sort`, `limit` and `offset` are ignored | `{total:number}` | Can be slightly out of date |

There is no `paginated` option. Fetch the count once per set of filters, as described in [Counting](videos-and-live.md#counting).

| Parameter | Behavior |
|---|---|
| `q` | Up to 200 characters. Every word must match the title, or a name, channel id or org of a channel involved. `"quoted words"` must appear together; `-word` excludes |
| `org`, `vtuber` | All of them must be involved. Repeat `org` for several, since names can contain commas. `vtuber` takes channel ids and can also be comma-separated |
| `channel_id` | Uploader |
| `type`, `status`, `topic`, `lang` | Any of these. `type` defaults to `stream,clip` |
| `from`, `to` | `from` is inclusive, `to` is exclusive. ISO 8601 or epoch milliseconds |
| `has_song` | `none`, `one` or `many` |
| `sort` | `latest` (default), `oldest`, `score`, `longest`, `shortest`, `views`. Ties are ordered by id |
| `limit`, `offset` | At most 50 per page (default 25), and 10,000 results in all |

Items are v2 list videos with `mentions` and live info. Twitch streams are found too, while they are live. Differences from v3:

- Clips that mention nobody, other videos without an org or mention, and hidden videos never show up.
- Placeholders only show up when `type` asks for them.
- `has_song=none` and `sort=views` work. In v3, the first matched nothing and the second did not sort.
- Japanese titles can't be found by romaji (`utawaku` for 歌枠). Talents can still be found by their English name.
- Descriptions can't be searched.
- No facets.
- As in v3, hardly any stream has a `lang`, so filtering by it leaves out streams.

## Data Models / DTOs
```typescript
interface V2Search {
  sort?: 'newest' | 'oldest' | 'longest';
  lang?: string[]; target?: string[]; conditions?: {text?: string; tag?: string}[];
  topic?: string[]; vch?: string[]; org?: string[];
  paginated?: boolean; offset: number; limit: number;
}
interface V3Search {
  q?: { search: string; description?: string; org?: string[]; vtuber?: string[];
    type?: string[]; topic?: string[]; lang?: string[]; uploader_id?: string;
    from?: string | number; to?: string | number; has_song?: 'none'|'one'|'many'; advanced?: string };
  tags?: string[]; facet?: string[];
  sort: 'latest'|'oldest'|'score'|'longest'|'shortest'|'views';
  search_after?: unknown[]; offset: number; limit: number;
}
```

Example v2 request:

```json
{"sort":"newest","target":["stream","clip"],"conditions":[{"text":"concert"}],"lang":["en"],"paginated":true,"offset":0,"limit":25}
```

Example v3 request and minimal illustrative result:

```json
{"q":{"search":"concert","type":["stream"],"has_song":"many"},"sort":"latest","offset":0,"limit":25}
```

```json
{"took":2,"timed_out":false,"hits":{"total":{"value":0,"relation":"eq"},"hits":[]},"aggregations":{}}
```

Use `hits.hits[]._source` as video data and retain each hit's `sort` array if using search_after. This response is different from `{items,nextPage}` on GET v3 videos. Proxy/connector endpoints are passthrough integration surfaces; their complete external-library schema is not declared in this backend. Their fields should remain opaque unless your frontend already uses that connector.

## Validation Rules / Enums
Use nonempty q/queryText for useful searches, positive integer limits, and nonnegative offsets. v3 search should use at most 50. V2 `conditions[].tag` is unimplemented and ignored. V3 supports typed query `q` or encoded `tags` such as `search:concert`, `type:stream`, `has_song:one`; q takes precedence. Autocomplete t supports `vtuber`, `topic`, `any_channel`, and the implemented `clipper` selector; unsupported values are not consistently rejected.

## Business Logic & Edge Cases
V2 conditions and requested involved channels are ANDed; multiple requested organizations are also ANDed by the implementation, despite an older comment describing OR. Topic/language lists use membership. V3 song filters map none to 0, one to 1, many to ≥2. No browser cursor decoding is needed for GET lists; POST search uses its separate array cursor.

Renew is a GET mutation that crawls only streams and throttles each video for 10 minutes. It returns after upstream processing, so it may take longer than ordinary reads. Saved comments and `c=1` video detail are invalidated once renewed comments are stored.

## Integration Notes
Debounce autocomplete, discard out-of-order responses, and reset pagination on filter changes. Use paginated JSON booleans for POST v2 search. When paging, call the `/count` route once per filter set and omit `paginated` from the search itself; see [Counting](videos-and-live.md#counting). Avoid optimistic search results and disable duplicate renew clicks. There are no search-specific sockets.

## Test Scenarios
1. Empty autocomplete/search and incomplete nested video fields.
2. Missing comment q produces 400; excessive v3 search size currently produces 500.
3. V2 versus v3 response containers are handled separately.
4. Renew on clip or repeated stream request returns 400; never prefetch renew.
