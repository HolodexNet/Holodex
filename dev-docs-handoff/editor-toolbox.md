# Editor Toolbox: implementation spec

Status: frontend and holoapi routes built. Covers the frontend (this repo) and the new `/api/editor/*` routes (holoapi). Read [conventions.md](conventions.md) and [curation.md](curation.md) first, and the repo's `CLAUDE.md` for code conventions.

## 1. Goal and scope

An internal toolbox inside Holodex for editors and admins, many of whom are not comfortable working with the database. It replaces the current external "Regex Tester" page, which runs a topic regex against the database and lists up to 40 matching rows (`title`, `regexp_matches`, `bit_len`, `current` topic, `id`).

**Build now**

1. Toolbox shell and access control
2. Regex Lab
3. Quick Ops
4. Channels (admin only, section 10)

**Not now** (do not build): channel approval queue (later addition), topic manager, placeholder management (will be public-side and contributable), audit log, report inbox.

**Product rules**

- English only. No i18n: write strings inline, add nothing to `ui.yml`.
- Desktop only. Design for widths of 1024px and up; narrower screens only need to not break (horizontal scroll on the results table is fine). No bottom-nav entry.
- Editors and admins see the same things, except Channels, which is for admins.
- It ships to production, so the UI quality bar is the same as the public site.

## 2. Access control

- Add the capability `"toolbox.access"` to `Capability` and `CURATOR` in `src/lib/permissions.ts`, so `can(user, "toolbox.access")` is true for editors and admins.
- Entry points, rendered only when `can()` is true:
  - `src/components/layout/app-sidebar.tsx`: an "Editor Toolbox" item in the `site` list, always visible (not behind "Show more").
  - `src/components/layout/user-menu.tsx`: a menu item next to "Settings".
- Route guard on the whole `/editor` subtree: anyone else, logged out included, gets `NotFoundPage`. Do not redirect to login.
- The role in `useAuth` is persisted and refreshed on load (`useSessionRefresh` in `app-root.tsx`), so it can be briefly stale. The server is the authority. On a 403 from any editor route, call `api.refreshSession()` and `setSession` with the result; the guard then reacts by itself.
- Lazy-load everything under `/editor`, so ordinary visitors never download it.
- Hiding the UI is not security. **Every `/api/editor/*` route must require a JWT and check the role currently stored for the user**, not only the JWT claim (same as the `/v3/smart/*` routes).

## 3. Shell

Routes in `src/main.tsx`, inside `AppShell`:

| Path | Page |
|---|---|
| `/editor` | Redirects to `/editor/regex` |
| `/editor/regex` | Regex Lab |
| `/editor/ops` | Quick Ops |
| `/editor/channels` | Channels (admin only; Not Found for editors) |

- Layout: a narrow secondary side navigation (about 12rem) listing the tools, with the tool filling the remaining width. `PageShell` tops out at `6xl`; the Lab needs the full width, so add a `full` width variant or skip `PageShell`.
- Define tools in one array (`id`, `path`, `label`, `description`, `icon`, lazy component) that drives both the routes and the side navigation. Adding the approval queue later should mean adding one entry and one page.
- Set the document title per tool (`src/hooks/use-document-title.ts`).

## 4. Regex Lab

### 4.1 What it does

The editor picks a topic, edits its regex, sees which videos it matches and whether that topic would actually win each of them, then saves the regex and optionally applies the topic to videos.

**Matching happens only on the server.** The regexes are Postgres syntax (for example `\y` is a word boundary), which JavaScript cannot reproduce faithfully. Never evaluate a topic regex in the browser.

When several topics match a title, the internal topic assignment engine weighs each by the topic's `significance` and the match's bit length. This lets a short, desirable topic outweigh a longer word that is more generic. **The server computes the winner; the client never reimplements the weighting.**

### 4.2 Layout

```
┌ Topic [ membersonly ▾ ]  Significance [ 5 ]          [Revert] [Save]  ┐
│ ┌ regex (monospace, multiline, autosizing) ─────────────────────────┐ │
│ │ メン限|メンバー(?:シップ)?限定|member(?:[-\s]?ship)?…             │ │
│ └───────────────────────────────────────────────────────────────────┘ │
│ Org [All ▾] Type [Stream, Placeholder ▾] Since [All time ▾] [Manual] [Run ⌘↵] │
└───────────────────────────────────────────────────────────────────────┘
▸ Test titles (3 pass · 1 fail)
[All] [No topic] [Same topic] [Other topic] [Gained] [Lost]      Newest 100 matches
☐  thumb  Title with 【メン限】 highlighted   Channel  Date  Current  Manual  Winner
```

### 4.3 Behaviour

**Topic picker**
- Searchable `Combobox` over `GET /api/editor/topics`, showing video count and whether it has a regex.
- Typing an unknown name offers `Create topic "x"`. Nothing is written until Save.
- Selecting a topic loads its saved regex and significance. With unsaved edits, confirm before switching or leaving the page.
- The Lab also works with no topic selected, as a plain tester: Winner, Gained/Lost, Save and Apply are hidden.

**Running**
- Runs on the button or Ctrl/Cmd+Enter only, never on each keystroke (queries are expensive and the client has a request budget). Show the matching shortcut label for the platform.
- Cancel the in-flight request when a new run starts (pass `signal`). Keep the previous results visible, dimmed, while loading.
- When the editor has changed since the shown results, mark them "out of date".
- Show how long the query took and what it found ("12 matches since 21 Sep", or "Newest 100 matches of all time").
- An invalid regex (400) shows the server's message directly under the editor. A timeout (504) suggests narrowing "Since" or simplifying the pattern.

**Results**
- Views: All, No topic, Same topic, Other topic, Gained, Lost. Each is a server-side `view` holding the newest 100 videos that satisfy it, not a slice of All. There is no paging and there are no per-view counts: see "Speed" below.
- "Manually tagged only" narrows every view to videos whose topic a person set or cleared.
- Gained and Lost compare the draft with the saved regex. Disable them when the draft equals the saved one or the topic has none.
- Columns: checkbox, thumbnail, title with matched spans highlighted, channel, date, current topic, manual, winner.
- Winner reads "This topic", or "`singing` beats it". A tooltip lists every candidate with significance, match bit length and strength.
- Each title links to `/watch/{id}` in a new tab.

**Test titles**
- A collapsible list where the editor pastes titles marked "should match" or "should not match".
- Sent with each run and evaluated by the server; each shows pass or fail with highlights.
- Kept per topic in `localStorage`.

**Save**
- `PUT /api/editor/topics/{id}`. The confirmation shows the old and new regex and the significance change, and points to the Gained and Lost views (or says the draft has not been run).
- On 409 (someone else changed it), show their version beside the draft and let the editor reload or overwrite deliberately.
- Saving changes how topics are assigned from then on. It does not retag existing videos; say so in the dialog.

**Apply topic to selected videos**
- A bar appears when rows are selected: "Apply `topic` to N videos". The topic must already be saved (exist on the server).
- The confirmation states how many selected videos currently have a different topic and will be overwritten.
- Uses the existing `api.curation.setTopics(planTopicEdit(ids, topic), signal)` (`POST /v2/topics/videos`, at most 2000 ids), then `reconcileVideoEdits`. Report `skipped_video_ids`; do not report success for them.
- Offer Undo in the toast: restore the previous topics, one call per distinct previous topic (including `null`).

**Convenience**
- URL holds `topic`, `org`, `type`, `since`, `view` and the draft pattern, so a link reproduces a test. A link never saves anything.
- History of the last 20 run patterns in `localStorage`, restorable from a menu.
- A small cheat sheet popover for Postgres regex: `\y`, `\Y`, `\m`, `\M`, `(?:…)`, `(?!…)`, `\d`, `\s`, and how `\b` differs (in Postgres it is backspace, not a word boundary).

## 5. Quick Ops

Three cards, each a textarea taking one entry per line plus a run button.

| Card | Accepts per line | Action |
|---|---|---|
| Add or refresh videos | YouTube URL, Holodex watch URL, or bare 11-character id | `POST /api/editor/videos/refresh` |
| Recrawl channels | Channel URL, `@handle`, or `UC…` id | `POST /api/editor/channels/recrawl` |
| Check or unset topics | Same as for videos | `POST /api/editor/videos/topics`, then `/unset` for the ticked rows |

- Parse as the editor types and preview: N valid, N duplicates removed, and the invalid lines with the reason. Reuse `VIDEO_URL_REGEX` (`src/lib/consts.ts`) and `parseChannelInput` (`src/lib/channel-request.ts`). `VIDEO_URL_REGEX` does not accept a bare id, `shorts/` links or extra query parameters before `v=`; handle those in the new parser.
- At most 50 valid entries per run. Invalid lines do not block the valid ones.
- Show one result row per entry with status and message. Refresh and recrawl only **queue** work, so say "Queued", never "Updated".
- Check shows each video's topic, who set it (a person, the crawler or the topic rules) and what the rules would pick. Rows set by a person start ticked; rows already set by the rules cannot be unset.
- Unset happens at once, after a confirmation listing each video's topic before and after. Say how it differs from clearing: a cleared topic is a person's decision that there is none, and the rules never touch that video again.
- "Retry failed" resends only failed entries. No automatic retries.

## 6. API contract (new, holoapi)

Browser paths are `/api/editor/...`. Mount them the way `/v2` is mounted, taking the deployment's `/api` prefix and the dev proxy's `REWRITE_API_ROUTES` into account.

**All routes:** JWT required; stored role must be `editor` or `admin`; no shared response caching; JSON in and out; errors are `{"message": "..."}`. 401 missing or invalid token, 403 not an editor, 400 invalid input.

| Method and path | Purpose |
|---|---|
| GET `/api/editor/topics` | All topics with regex and significance |
| PUT `/api/editor/topics/{id}` | Create or update a topic's regex and significance |
| POST `/api/editor/regex/test` | Run a draft regex |
| POST `/api/editor/videos/refresh` | Queue videos to be added or refreshed |
| POST `/api/editor/channels/recrawl` | Queue channel recrawls |
| POST `/api/editor/videos/topics` | Who set each video's topic, and what the rules would pick |
| POST `/api/editor/videos/topics/unset` | Return videos to the topic rules |

### Topics

```typescript
interface EditorTopic {
  id: string
  regex_hint: string | null
  significance: number | null
  count: number // videos currently carrying this topic
}
// GET /api/editor/topics            -> EditorTopic[]
// PUT /api/editor/topics/{id}       -> EditorTopic
interface TopicWrite {
  regex_hint: string | null
  significance: number | null
  /** What the editor loaded; 409 if the stored value differs. Omit when creating. */
  expected?: { regex_hint: string | null; significance: number | null }
  /** Must be true to create; 409 if the topic already exists. */
  create?: boolean
}
```

- `{id}` is URL-encoded. An unknown id without `create` is 404.
- A 409 body is `{"message": "...", "current": EditorTopic}`.
- Validate the regex by compiling it in Postgres before storing (400 with the Postgres message).
- Creating should also approve the topic. Do not reuse the current `POST /v2/topics` path as is: see the approval bug in [curation.md](curation.md).

### Regex test

```typescript
interface RegexTestRequest {
  pattern: string // 1 to 2000 characters
  topic_id?: string | null // may name a topic that does not exist yet
  significance?: number | null // the draft value, used to rank
  org?: string
  types?: ("stream" | "placeholder")[] // clips are never assessed for topics
  since?: string | null // ISO date; null means all time
  manual?: boolean // only topic_approver_id > 1; 1 and -1 are the crawler's own
  view?: "all" | "untagged" | "same" | "other" | "gained" | "lost"
  limit?: number // default and max 100
  samples?: string[] // test titles, at most 50
}

interface Span {
  start: number // Unicode code points, inclusive
  end: number // Unicode code points, exclusive
}

interface Candidate {
  topic_id: string
  significance: number | null
  bit_length: number
  strength: number
}

interface RegexTestResponse {
  rows: {
    id: string
    title: string
    type: "stream" | "placeholder"
    channel: { id: string; name: string; english_name?: string | null }
    available_at: string | null
    current_topic_id: string | null
    manual: boolean
    matches: Span[] // empty for "lost" rows
    winner_topic_id: string | null
    candidates: Candidate[]
  }[]
  has_more: boolean // older videos in this view were not returned
  samples: Span[][] // same order as the request
  took_ms: number
}
```

Example request:

```json
{"pattern":"メン限|\\ymen[-\\s]?gen\\y","topic_id":"membersonly","significance":5,"types":["stream","placeholder"],"since":"2026-09-21","view":"all"}
```

Semantics:

- Match with the **same operator, flags and text columns as the topic assignment engine**, preferably by calling the same code.
- `candidates` and `winner_topic_id` use the engine's own ranking, with the selected topic's saved regex and significance replaced by the draft ones. Without `topic_id`, return `winner_topic_id: null`, `candidates: []`, and no rows for `same`, `other`, `gained` and `lost`; `untagged` still works.
- `gained`: matches the draft but not the saved regex. `lost`: the reverse.
- Newest first.

Speed: a topic regex costs up to about 100µs per title over millions of videos, so counting every match cannot work. The server walks the 100,000 most recently published videos in date order, stopping once it has enough, and only falls back to a parallel scan of the whole table when that is not enough.

Safety: editors are running arbitrary regexes against production data.

- Pass the pattern as a bound parameter, never by string concatenation.
- Run in a read-only transaction with `statement_timeout` of 30s; on timeout return 504.
- Rate limit and cap concurrency per user, so one slow pattern cannot starve the pool.

### Quick Ops

```typescript
// POST /api/editor/videos/refresh    body: { ids: string[] }  // YouTube ids, max 50
// POST /api/editor/channels/recrawl  body: { ids: string[] }  // UC ids or @handles, max 50
interface OpsResponse {
  results: {
    id: string // exactly as sent
    status: "queued" | "not_found" | "failed"
    message?: string
  }[]
}
```

Return 200 with per-item results even when some fail. Reuse the behaviour behind `POST /v2/external/notice` and `POST /v2/channels/:id/bump`, but resolve handles and report unknown channels as `not_found`.

### Video topics

```typescript
// POST /api/editor/videos/topics        body: { ids: string[] }  // max 50; changes nothing
// POST /api/editor/videos/topics/unset  body: { ids: string[] }  // max 50; returns the new state
interface VideoTopicsResponse {
  videos: {
    id: string
    title: string | null
    type: string
    topic_id: string | null
    set_by: "person" | "crawler" | "rules" // approver above 1; 1; null or -1
    rules_topic_id: string | null // what the rules pick from the title
  }[] // in request order, without repeats
  not_found: string[]
}
```

Unset writes the rules' pick and removes the approver, so later title and rule changes apply again. Videos already set by the rules are left as they are.

## 7. Implementation notes (frontend)

- Add an `api.editor` group in `src/lib/api.ts`, all calls with `auth: "required"`. The 409 body is needed by the UI, and `ApiError` currently keeps only the message: extend it to carry the parsed response body.
- Put pure logic in `src/lib/editor/` (no React or DOM, relative `.ts` imports): highlight segmentation from code-point spans (titles contain emoji and other astral characters, so do not slice by UTF-16 index), Quick Ops line parsing, and Lab URL state. Cover the first two with tests in `tests/`.
- Reuse `components/ui` (Combobox, Dialog, Badge, Chip, Checkbox, Tabs or ToggleGroup, Kbd, Skeleton, Empty, Tooltip, Popover) and `StateMessage`. There is no table component; use a semantic `<table>` with a sticky header.
- New icons: `npx iconx add <name>`.
- A 404 without a message from an editor route shows "This tool's server support isn't deployed yet".

### UI quality bar

- Dense, calm, work-tool layout: compact rows, aligned columns, tabular numbers, monospace only for patterns and ids. No decorative hero, gradients or marketing copy.
- Highlights must be readable in light and dark themes and over CJK text; use theme tokens.
- Every async surface has idle, loading, empty, error and success states. The idle Lab explains what to do in one line.
- Keyboard: Ctrl/Cmd+Enter runs, Ctrl/Cmd+S saves (suppress the browser dialog), shift-click selects a range of rows.
- Nothing destructive happens without a confirmation that states the exact effect.

## 8. Acceptance checks

1. A normal or logged-out user sees no entry point and gets Not Found on `/editor/*`; the editor bundle is not requested.
2. An editor and an admin see both entry points and both tools.
3. A demoted user with an old session loses the toolbox after the first 403.
4. `\y` patterns run unchanged; highlights are correct on titles containing emoji before the match.
5. Draft edits show "out of date" until rerun; Save warns if the draft was never run.
6. A concurrent topic change produces the 409 flow, not a silent overwrite.
7. Bulk apply reports skipped videos, and Undo restores mixed previous topics.
8. Quick Ops with a mix of valid, duplicate and invalid lines sends only the unique valid ones.
9. `npx tsc -p tsconfig.app.json --noEmit`, `npm run lint` and `npm test` pass.

Do not do browser testing unless the person you are working for asks for it.

## 9. To confirm with the backend owner

These are assumptions from the old tool's columns and the maintainer's description, not verified against holoapi:

1. How the topic assignment engine combines `significance` and bit length into `strength`, what exactly bit length measures (assumed: `bit_length` of the matched text), and how ties break.
2. Which operator, flags and columns the engine matches against.
3. The Postgres version: code-point match positions are simplest with `regexp_instr` (Postgres 15+).
4. Whether "all time" is fast enough to offer in "Since".

## 10. Channels (admin only)

Edits the VTubers and clippers Holodex indexes. Replaces the external admin tool and covers what the Discord bot's `/vtuber`, `/clipper`, `/setactive` and `/setinactive` change. It does not create or delete channels. A VTuber's external channels are managed in its panel.

- Capability `channel.manage`, held by admins only. The tool is absent from the side navigation and its route for anyone else.
- Every route below also requires the stored role to be `admin` (401 logged out, 403 otherwise, editors included).

| Method and path | Purpose |
|---|---|
| GET `/api/editor/channels` | One page of a tab. `view` = `vtuber`, `ungrouped` (VTubers without an org) or `subber`; `q`, `org`, `status` = `all`/`active`/`inactive`, `sort` = `name`/`subscribers`/`videos`/`added`/`group` (`org`, then `suborg`, as the public list), `order`, `offset`, `limit` (max 100). Returns `{channels, total, counts}`; `counts` is the search's matches per tab |
| GET `/api/editor/channels/{id}` | One channel |
| PATCH `/api/editor/channels/{id}` | `{changes, expected}` for `english_name`, `org`, `suborg`, `lang`, `twitter`, `twitch`, `inactive`. Returns `{channel, retagged_videos}`; 409 `{message, current}` if an `expected` value is stale |
| GET `/api/editor/orgs` | Every organization with its VTuber count |
| GET `/api/editor/suborgs?org=` | The org's groups in list order: `{group, min, max, count, codes}`, with `codes` = `{code, count, inactive}[]` |
| GET `/api/editor/channels/{id}/externals` | `{externals}`: the channels bound to a VTuber, each `{id, name, english_name, photo, yt_handle, inactive, videos}`. Every route below returns the new list |
| POST `/api/editor/channels/{id}/externals` | `{channel}`, a `UC…` id or `@handle`, looked up on YouTube. Adds `bound: {id, title}`. 409 if it is bound already or has its own Holodex page |
| PATCH `/api/editor/channels/{id}/externals/{externalId}` | `{inactive}` |
| DELETE `/api/editor/channels/{id}/externals/{externalId}` | Unbinds |

Write rules:

- `null` unsets a field. `org` must exist. `suborg` is a two-character code followed by the group name.
- Codes sort groups, and members within a group, so one group can hold several. They are often not digits (`c `, `d_`, `0v`), and many orgs give graduated members the code after the active ones'. The public list shows a group at its lowest code. A code without a name (`ZZ`) means no group.
- External channel changes are saved as they are made, apart from the panel's draft. Binding clears `crawled_at`, so the next crawl is a full one. Unbinding sets `index_all` to false and leaves the videos already collected under the VTuber.
- Merging a channel that has its own page (`/mergechannel`), swapping which channel is primary (`/swapchannel`) and giving an external channel its own page (`/createchannel`) stay in the Discord bot.
- Handles are stored without `@`; links are rejected by the server (the page strips them before sending).
- Clippers cannot be given an org or group.
- Changing a clipper's `lang` also sets it on their videos and queues them for analysis, as `/clipper` does.
