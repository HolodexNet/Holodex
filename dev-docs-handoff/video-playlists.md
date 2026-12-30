# API Handoff: Saved video playlists

## Business Context
Users maintain ordered lists of catalog videos. These numeric-ID playlists differ from Musicdex song playlists: names, request shapes, membership methods, and IDs are incompatible.

## Endpoints
API access gate applies to all routes. JWT is required except public detail.

| Method/path | Request | Success | Errors |
|---|---|---|---|
| GET `/v2/users/playlists` | JWT | Own summaries with `id,name,user_id,video_ids,video_count,updated_at`, most recently updated first | Shared auth errors |
| GET `/v2/playlist/:id` | Public after API gate | `{id,name,user_id,videos:[...]}` | 404 `Video id not found` (message refers to playlist lookup) |
| POST `/v2/playlist` | JWT; `{id?,user_id,name,video_ids}` | Numeric playlist ID | 421 status text on user mismatch; 403 if supplied existing ID is not owned |
| DELETE `/v2/playlist/:id` | JWT | Numeric deleted count | Non-owned/nonexistent ID can return zero |
| GET `/v2/video-playlist/:videoId` | JWT | `[{id,name,contains:boolean}]` | Shared errors |
| PUT `/v2/video-playlist/:playlistId/:videoId` | JWT; no body | Boolean `true` | 400 `Permission Denied`; duplicate add can fail |
| DELETE `/v2/video-playlist/:playlistId/:videoId` | JWT; no body | Boolean `true` | 400 `Permission Denied` |

Example save request:

```json
{"user_id":42,"name":"Watch later","video_ids":["abcdefghijk","lmnopqrstuv"]}
```

## Data Models / DTOs
```typescript
interface SaveVideoPlaylist { id?: number; user_id: number; name: string; video_ids: string[] }
interface VideoPlaylistDetail { id: number; name: string; user_id: string | number; videos?: Video[] }
interface VideoPlaylistStub { id: number; name: string; user_id: string | number; video_ids: string[] | null; video_count?: number; updated_at: string }
```
Detail contains nested `videos`, despite an internal return annotation mentioning `video_ids`. User summary previews contain only the first four videos; do not treat them as full playlist content. `video_count` is the total. Servers from before it was added also picked the preview by `order < 4`, so a playlist whose first four videos had been removed one at a time was missing from the list.

## Validation Rules / Business Logic
Send the logged-in user's numeric ID as `user_id`. Updating replaces all membership/order, drops unknown video IDs, and deduplicates supplied IDs while preserving order. A save runs in one transaction. Servers from before `video_count` ran the writes one by one, so a failed request could leave a partial save. Incremental add appends after maximum order; remove does not renumber entries. There is no private/listed flag on video playlist reads.

## Integration Notes
All changes in the web app go through `editPlaylist` (`src/lib/playlists/queries.ts`), which shows them right away and hands them to a per-playlist queue (`writer.ts`). Adding one video uses the incremental PUT. Anything else re-reads the playlist, replays the queued edits on it and saves the full list, so another tab or device is not overwritten. A failed save keeps its edits until the user retries or discards them, and a retry does not read the list back, since the server may hold a partial save. No playlist-specific real-time events or HTTP cache middleware are configured.

Links to a video in a playlist are `/watch/:id?playlist=:playlistId`, as in the previous UI. The watch page then lists the playlist beside the video and carries on through it, skipping videos that would not play. The mini player plays playlists too.

## Test Scenarios
1. Create returns an ID; detail contains ordered video objects.
2. Update drops unknown IDs and duplicates; summary is only a preview.
3. Owner mismatch gives 421/403; membership permission failure gives 400.
4. Empty playlist/delete-zero state renders correctly.
