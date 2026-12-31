import { ALL_VTUBERS } from "@/lib/consts"
import { compareLists, type Run, type Timing } from "@/lib/api-compare"
import { apiRequestBudget } from "@/lib/api-rate-limit"
import type { ChannelRequestBody } from "@/lib/channel-request"
import type {
  ChannelList,
  ChannelListQuery,
  ChannelPatch,
  ChannelSaveResult,
  EditorChannel,
  OrgSummary,
  Suborg,
  EditorTopic,
  OpsResponse,
  RegexTestRequest,
  RegexTestResponse,
  TopicWrite,
  VideoTopicsResponse,
} from "@/lib/editor/types"
import { withMentionAdditions } from "@/lib/mention-cache"
import type { PlaceholderWrite } from "@/lib/placeholder"
import type { ReportField } from "@/lib/report"
import type { TopicPlan } from "@/lib/selection-actions/topics"
import type { SmartBody, SmartSnapshot } from "@/lib/selection-actions/smart"
import {
  isMentionSmartAction,
  type SmartActionId,
} from "@/lib/selection-actions/definitions"
import type {
  AutocompleteResult,
  Channel,
  ChannelSummary,
  FavoriteChannel,
  Org,
  SavedPlaylist,
  SavedPlaylistSummary,
  SiteStats,
  StaticChannel,
  User,
  V3VideoList,
  Video,
  VideoComment,
} from "@/lib/types"
import type { TlWireMessage } from "@/lib/tldex/messages"
import type { TlRoom } from "@/lib/tlclient/session"
import { getJwt, useAuth } from "@/stores/auth"
import { apiFetch } from "@/stores/backend"

/**
 * Holodex API client. The newest route is used wherever there is one: v4 for
 * video search, v3 for live, video lists and autocomplete. Account-scoped
 * routes are v2 only. Contracts: dev-docs-handoff/.
 */

const API = "/api"

export class ApiError extends Error {
  status: number
  /** Seconds to wait before retrying, when the server said so (429). */
  retryAfter?: number
  /** The parsed response body, for errors that carry more than a message. */
  body?: unknown

  constructor(
    status: number,
    message: string,
    retryAfter?: number,
    body?: unknown
  ) {
    super(message)
    this.name = "ApiError"
    this.status = status
    this.retryAfter = retryAfter
    this.body = body
  }
}

/** Arrays are sent as repeated parameters. */
type Query = Record<
  string,
  string | number | boolean | string[] | undefined | null
>

function toQuery(query?: Query): string {
  if (!query) return ""
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null || value === "") continue
    if (Array.isArray(value)) value.forEach((item) => params.append(key, item))
    else params.set(key, String(value))
  }
  const qs = params.toString()
  return qs ? `?${qs}` : ""
}

interface RequestOptions {
  method?: string
  query?: Query
  body?: unknown
  /** Attach the login token. "required" rejects locally when logged out. */
  auth?: boolean | "required"
  signal?: AbortSignal
  /** Filled in once the response is read. Also skips the browser's cache. */
  timing?: Timing
}

async function request<T>(
  path: string,
  options: RequestOptions = {}
): Promise<T> {
  const { method = "GET", query, body, auth, signal, timing } = options
  const isApi = path.startsWith(API + "/")
  if (isApi) await apiRequestBudget.acquire(signal)
  const headers: Record<string, string> = {}
  const requestJwt = auth ? getJwt() : null
  if (body !== undefined) headers["Content-Type"] = "application/json"

  if (auth) {
    const jwt = requestJwt
    if (jwt) headers.Authorization = `Bearer ${jwt}`
    else if (auth === "required") throw new ApiError(401, "Not logged in")
  }

  const started = performance.now()
  const res = await (isApi ? apiFetch : fetch)(`${path}${toQuery(query)}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    signal,
    cache: timing ? "no-store" : undefined,
  })
  if (isApi) apiRequestBudget.observe(res.headers, res.status)

  // Responses are not uniformly JSON (plain-text errors, HTML fallbacks).
  const text = await res.text()
  if (timing) {
    timing.ms = performance.now() - started
    timing.bytes = new Blob([text]).size
    timing.cache = res.headers.get("X-Cache") ?? "none"
  }
  let data: unknown = text
  if (res.headers.get("content-type")?.includes("json")) {
    try {
      data = JSON.parse(text)
    } catch {
      // keep the raw text
    }
  }

  if (!res.ok) {
    // An expired or revoked token: drop the session so the UI can react.
    if (res.status === 401 && auth && requestJwt && getJwt() === requestJwt)
      useAuth.getState().logout()
    const detail =
      data && typeof data === "object"
        ? ((data as { message?: string; error?: string }).message ??
          (data as { error?: string }).error)
        : typeof data === "string" && data.length < 200
          ? data
          : undefined
    const retryAfter = Number(res.headers.get("Retry-After")) || undefined
    throw new ApiError(res.status, detail || res.statusText, retryAfter, data)
  }

  return data as T
}

/**
 * A route the server lacks answers 200 with an HTML page rather than 404, so
 * the toolbox checks each response's shape before trusting it.
 */
async function editorRequest<T>(
  path: string,
  valid: (data: unknown) => boolean,
  options: RequestOptions
): Promise<T> {
  const data = await request<unknown>(`${API}/editor/${path}`, {
    ...options,
    auth: "required",
  })
  if (typeof data === "string") throw new ApiError(404, "Not deployed")
  if (!data || !valid(data))
    throw new ApiError(502, "The server sent an unexpected response.")
  return data as T
}

const hasResults = (data: unknown) =>
  Array.isArray((data as OpsResponse).results)

const hasVideoTopics = (data: unknown) =>
  Array.isArray((data as VideoTopicsResponse).videos)

const isChannel = (data: unknown) =>
  typeof (data as EditorChannel | undefined)?.id === "string"

/**
 * A stream that never started stays "upcoming"/"live" in the index. Hide
 * those once they are two hours past their scheduled start.
 */
function isStale(video: Video): boolean {
  if (video.start_actual || !video.start_scheduled) return false
  return (
    Date.now() - new Date(video.start_scheduled).getTime() > 2 * 60 * 60 * 1000
  )
}

function byStartTime(a: Video, b: Video): number {
  const diff =
    new Date(a.available_at ?? 0).getTime() -
    new Date(b.available_at ?? 0).getTime()
  return diff || a.id.localeCompare(b.id)
}

function normalizeLive(videos: Video[]): Video[] {
  return videos
    .map((video) => withMentionAdditions(video))
    .filter((v) => !isStale(v))
    .sort(byStartTime)
}

/** A TLdex room's chat route: a catalog video, or `custom` plus its id. */
function roomChatsPath(room: TlRoom): string {
  const id = room.kind === "video" ? room.videoId : "custom"
  return `${API}/v2/videos/${encodeURIComponent(id)}/chats`
}

const roomQuery = (room: TlRoom): Query =>
  room.kind === "custom" ? { custom_video_id: room.customId } : {}

/** v3 has no "All Vtubers" pseudo-org; the filter is simply omitted. */
const orgParam = (org: string) => (org === ALL_VTUBERS ? undefined : org)

/** Where each v3 cursor is in its list, as v2 pages by offset. */
const cursorOffsets = new Map<string, number>()

/**
 * Loads a list from v3. In development, v2 is asked for the same list and the
 * console shows how they compare; the page never waits for it.
 */
function listV3(
  route: "live" | "videos",
  { nextPage, ...query }: Query,
  signal?: AbortSignal
): Promise<V3VideoList> {
  const v3Path = `${API}/v3/${route}`
  const v3Query = { ...query, nextPage }
  if (!import.meta.env.DEV)
    return request<V3VideoList>(v3Path, { query: v3Query, signal })

  const run = <T>(path: string, query: Query): Run<T> => {
    const timing = { ms: 0, bytes: 0, cache: "none" }
    return { timing, result: request<T>(path, { query, signal, timing }) }
  }
  const v3 = run<V3VideoList>(v3Path, v3Query)

  const list = JSON.stringify([route, query])
  const offset = nextPage ? cursorOffsets.get(`${list}${nextPage}`) : 0
  if (offset === undefined) return v3.result
  v3.result.then(
    (page) =>
      page.nextPage &&
      cursorOffsets.set(
        `${list}${page.nextPage}`,
        offset + (page.items?.length ?? 0)
      ),
    () => {}
  )
  const v2 = run<Video[]>(`${API}/v2/${route}`, {
    ...query,
    offset: offset || undefined,
  })
  const label = `${query.org ?? ALL_VTUBERS}, ${query.type}, offset ${offset}`
  void compareLists(route, label, v3, v2, signal)
  return v3.result
}

export interface VideoListQuery {
  org?: string
  type: string
  status: string
  include?: string
  lang?: string
  /** ISO date; only videos available before it. */
  to?: string
  /** Drops videos scheduled further ahead than this many hours. */
  max_upcoming_hours?: number
  limit: number
}

export type SearchSort =
  "latest" | "oldest" | "score" | "longest" | "shortest" | "views"

export interface VideoSearchQuery {
  /** At most 200 characters. */
  q?: string
  org?: string[]
  vtuber?: string[]
  topic?: string[]
  type?: string[]
  lang?: string[]
  from?: string
  to?: string
  has_song?: "none" | "one" | "many"
}

export interface CommentSearchQuery {
  comment: string
  sort: "newest" | "oldest" | "longest"
  lang: string[]
  target: string[]
  vch: string[]
  org: string[]
  topic: string[]
}

/** Shared by the list and its count so both filter on exactly the same thing. */
const commentSearchBody = <T extends { comment: string }>(params: T) => ({
  ...params,
  comment: [params.comment],
  conditions: [],
})

export const api = {
  channels: (
    query: {
      org?: string
      sort: string
      order: string
      limit: number
      offset: number
      type?: string
    },
    signal?: AbortSignal
  ) =>
    request<Channel[]>(`${API}/v2/channels`, {
      query: { ...query, org: query.org ? orgParam(query.org) : undefined },
      signal,
    }),

  channel: (id: string, signal?: AbortSignal) =>
    request<Channel>(`${API}/v2/channels/${encodeURIComponent(id)}`, {
      signal,
    }),

  channelVideos: async (
    id: string,
    tab: "videos" | "clips" | "collabs",
    offset: number,
    signal?: AbortSignal
  ) => {
    const result = await request<Video[] | { items: Video[] }>(
      `${API}/v2/channels/${encodeURIComponent(id)}/${tab}`,
      {
        query: { limit: 24, offset, include: "mentions" },
        signal,
      }
    )
    return (Array.isArray(result) ? result : (result.items ?? [])).map(
      withMentionAdditions
    )
  },

  setFavorite: (id: string, favorite: boolean) =>
    request(`${API}/v2/users/favorites`, {
      method: "PATCH",
      auth: "required",
      body: [{ op: favorite ? "add" : "remove", channel_id: id }],
    }),

  // -- Public metadata (static routes, not rate limited) --------------------
  orgs: (signal?: AbortSignal) =>
    request<Org[]>("/statics/orgsV2.json", { signal }),

  topics: (signal?: AbortSignal) =>
    request<{ id: string }[]>("/statics/topics.json", { signal }),

  stats: (signal?: AbortSignal) =>
    request<SiteStats>("/statics/stats.json", { signal }),

  channelInfo: (id: string, signal?: AbortSignal) =>
    request<StaticChannel>(`/statics/channel/${encodeURIComponent(id)}.json`, {
      signal,
    }),

  video: async (id: string, signal?: AbortSignal) =>
    withMentionAdditions(
      await request<Video>(`${API}/v3/videos/${encodeURIComponent(id)}`, {
        signal,
      })
    ),

  // -- Schedules and lists ---------------------------------------------------
  async live(org: string, signal?: AbortSignal): Promise<Video[]> {
    const res = await listV3(
      "live",
      {
        org: orgParam(org),
        type: "placeholder,stream",
        include: "mentions",
      },
      signal
    )
    return normalizeLive(res.items ?? [])
  },

  async videos(query: VideoListQuery, cursor?: string, signal?: AbortSignal) {
    const result = await listV3(
      "videos",
      {
        ...query,
        org: query.org ? orgParam(query.org) : undefined,
        nextPage: cursor,
      },
      signal
    )
    return {
      ...result,
      items: result.items?.map((video) => withMentionAdditions(video)) ?? [],
    }
  },

  /** One video in full, with its description and saved timestamp comments. */
  videoWithComments: async (id: string, signal?: AbortSignal) =>
    withMentionAdditions(
      await request<Video>(`${API}/v2/videos/${encodeURIComponent(id)}`, {
        query: { c: 1 },
        signal,
      })
    ),

  /**
   * Everything the watch page shows. `clipLangs` picks the clips of the same
   * source. Twitch's native ids are asked of v3, the catalog that lists them.
   */
  watchVideo: async (id: string, clipLangs: string[], signal?: AbortSignal) => {
    const version = id.startsWith("tw:") ? "v3" : "v2"
    return withMentionAdditions(
      await request<Video>(
        `${API}/${version}/videos/${encodeURIComponent(id)}`,
        { query: { c: 1, lang: clipLangs.join(",") }, signal }
      )
    )
  },

  /** Details for specific videos, by id; unknown ids are simply absent. */
  videosById: async (ids: string[], signal?: AbortSignal) => {
    const res = await request<Video[]>(`${API}/v2/videos`, {
      query: { id: ids.join(","), include: "live_info", limit: ids.length },
      signal,
    })
    return Array.isArray(res) ? res.map((v) => withMentionAdditions(v)) : []
  },

  /** A YouTube video the catalog has never seen; oEmbed has the basics. */
  youtubeOembed: (id: string, signal?: AbortSignal) =>
    request<{ title?: string; author_name?: string; author_url?: string }>(
      `https://www.youtube.com/oembed?${new URLSearchParams({
        url: `https://www.youtube.com/watch?v=${id}`,
      })}`,
      { signal }
    ),

  /** Popularity metric. A GET that counts, so call it only for real visits. */
  trackMultiviewLink: (layout: string) =>
    request<string>(`${API}/v2/multiview/record/${encodeURIComponent(layout)}`),

  /** Oldest first. `videoId` "custom" reads the room named by `custom_video_id`. */
  chatHistory: (
    videoId: string,
    query: {
      lang: string
      verified: boolean
      moderator: boolean
      vtuber: boolean
      limit: number
      before?: number
      custom_video_id?: string
    },
    signal?: AbortSignal
  ) =>
    request<TlWireMessage[]>(
      `${API}/v2/videos/${encodeURIComponent(videoId)}/chats`,
      { query, signal }
    ),

  /** Posts a translated line to a TLdex room, which also broadcasts it live. */
  postTranslation: (
    room: TlRoom,
    lang: string,
    body: { name: string; message: string; timestamp: number },
    signal?: AbortSignal
  ) =>
    request<{ res?: number; id?: string }>(roomChatsPath(room), {
      method: "POST",
      query: { lang, ...roomQuery(room) },
      body: { ...body, source: "user" },
      auth: "required",
      signal,
    }),

  /**
   * Rewrites one of the account's own lines, and answers with how many rows
   * changed: 0, still with status 200, when the id is not the account's own.
   * Nothing is broadcast, so live viewers keep the old text.
   */
  editTranslation: async (
    room: TlRoom,
    lang: string,
    body: { id: string; message: string; timestamp: number }
  ) =>
    Number(
      await request<number>(roomChatsPath(room), {
        method: "PUT",
        query: { lang, ...roomQuery(room) },
        body,
        auth: "required",
      })
    ) || 0,

  /**
   * Answers with how many rows went. The server does not check that the line
   * is the account's own, so only ever pass an id confirmed with an edit first.
   */
  deleteTranslation: async (room: TlRoom, id: string) =>
    Number(
      await request<number>(roomChatsPath(room), {
        method: "DELETE",
        query: { cid: id, ...roomQuery(room) },
        auth: "required",
      })
    ) || 0,

  savedPlaylists: (signal?: AbortSignal) =>
    request<SavedPlaylistSummary[]>(`${API}/v2/users/playlists`, {
      auth: "required",
      signal,
    }),

  savedPlaylist: async (
    id: number,
    signal?: AbortSignal
  ): Promise<SavedPlaylist> => {
    const playlist = await request<
      Omit<SavedPlaylist, "videos"> & Partial<SavedPlaylist>
    >(`${API}/v2/playlist/${id}`, { signal })
    return { ...playlist, videos: playlist.videos ?? [] }
  },

  /**
   * Creates a playlist, or replaces the one named by `id`, and answers with its
   * id. Videos the catalog does not know are silently left out.
   */
  savePlaylist: async (body: {
    id?: number
    user_id: string | number
    name: string
    video_ids: string[]
  }) => {
    const id = Number(
      await request<unknown>(`${API}/v2/playlist`, {
        method: "POST",
        body,
        auth: "required",
      })
    )
    if (!id) throw new ApiError(502, "The playlist was not saved")
    return id
  },

  deletePlaylist: (id: number) =>
    request<unknown>(`${API}/v2/playlist/${id}`, {
      method: "DELETE",
      auth: "required",
    }),

  /** Every playlist of the account, and whether this video is in it. */
  playlistMembership: (videoId: string, signal?: AbortSignal) =>
    request<{ id: number; name: string; contains: boolean }[]>(
      `${API}/v2/video-playlist/${encodeURIComponent(videoId)}`,
      { auth: "required", signal }
    ),

  /** Adds to the end. Fails if the video is already in the playlist. */
  appendToPlaylist: (id: number, videoId: string) =>
    request<unknown>(
      `${API}/v2/video-playlist/${id}/${encodeURIComponent(videoId)}`,
      { method: "PUT", auth: "required" }
    ),

  // -- Search ----------------------------------------------------------------
  autocomplete: (q: string, signal?: AbortSignal) =>
    request<AutocompleteResult>(`${API}/v3/search/autocomplete`, {
      query: { q, n: 6 },
      signal,
    }),

  autocompleteVtubers: (q: string, signal?: AbortSignal) =>
    request<AutocompleteResult>(`${API}/v3/search/autocomplete`, {
      query: { q, n: 10, t: "vtuber" },
      signal,
    }),

  autocompleteChannels: async (q: string, signal?: AbortSignal) => {
    const res = await request<AutocompleteResult>(
      `${API}/v3/search/autocomplete`,
      { query: { q, n: 8, t: "any_channel" }, signal }
    )
    return res.any_channel ?? []
  },

  async searchVideos(
    q: VideoSearchQuery,
    sort: SearchSort,
    offset: number,
    limit: number,
    signal?: AbortSignal
  ): Promise<Video[]> {
    const res = await request<Video[]>(`${API}/v4/search/videos`, {
      query: { ...q, sort, offset, limit },
      signal,
    })
    return res.map((video) => withMentionAdditions(video))
  },

  /** Total matching videos. The server caches it, so it can lag behind. */
  async countVideos(
    q: VideoSearchQuery,
    signal?: AbortSignal
  ): Promise<number> {
    const res = await request<{ total: number }>(
      `${API}/v4/search/videos/count`,
      { query: { ...q }, signal }
    )
    return res.total
  },

  /** Timestamp-comment search only exists on v2. */
  async searchComments(
    params: CommentSearchQuery,
    offset: number,
    limit: number,
    signal?: AbortSignal
  ): Promise<Video[]> {
    const res = await request<Video[]>(`${API}/v2/search/commentSearch`, {
      method: "POST",
      body: { ...commentSearchBody(params), offset, limit },
      auth: true,
      signal,
    })
    return Array.isArray(res) ? res.map((v) => withMentionAdditions(v)) : []
  },

  /** Total matching comments (not videos), whatever the page or sort. */
  async countComments(
    params: Omit<CommentSearchQuery, "sort">,
    signal?: AbortSignal
  ): Promise<number> {
    const res = await request<{ total: number }>(
      `${API}/v2/search/commentSearch/count`,
      { method: "POST", body: commentSearchBody(params), auth: true, signal }
    )
    return res.total
  },

  // -- Reports ---------------------------------------------------------------
  /**
   * Sends a report to the moderators. A 200 means it was accepted, not that it
   * reached anyone: the server also answers 200 when it discards one. Sending
   * posts a moderator message, so never retry this automatically.
   */
  reportVideo: (id: string, fields: ReportField[], signal?: AbortSignal) =>
    request<unknown>(`${API}/v2/reports/video/${encodeURIComponent(id)}`, {
      method: "POST",
      body: fields,
      auth: true,
      signal,
    }),

  /**
   * Same caveats as a video report. A 400 also comes back when the channel was
   * requested in the last three days; see `isDuplicateRequest`.
   */
  requestChannel: (body: ChannelRequestBody, signal?: AbortSignal) =>
    request<unknown>(`${API}/v2/reports/channel`, {
      method: "POST",
      body,
      signal,
    }),

  // -- Placeholders ----------------------------------------------------------
  /** All that a channel has coming up; the live routes stop at 48 hours. */
  channelSchedule: async (id: string, signal?: AbortSignal) => {
    const res = await request<Video[]>(`${API}/v2/videos`, {
      query: {
        channel_id: id,
        status: "live,upcoming",
        type: "stream,placeholder",
        include: "live_info",
        sort: "available_at",
        order: "asc",
        limit: 50,
      },
      signal,
    })
    return Array.isArray(res) ? normalizeLive(res) : []
  },

  /** A unique query, so that editing never starts from a cached copy. */
  placeholder: (id: string, signal?: AbortSignal) =>
    request<Video>(`${API}/v2/videos/${encodeURIComponent(id)}`, {
      query: { _curation: crypto.randomUUID() },
      signal,
    }),

  /**
   * A 200 can still be a refusal, so read it with `readSaveResponse`. An invite
   * goes without the login token: its 401 must not end the session.
   */
  savePlaceholder: (
    body: PlaceholderWrite,
    invite?: string,
    signal?: AbortSignal
  ) =>
    request<unknown>(`${API}/v2/videos/placeholder`, {
      method: "POST",
      query: { token: invite },
      body,
      auth: invite ? false : "required",
      signal,
    }),

  deletePlaceholder: (id: string) =>
    request<unknown>(`${API}/v2/videos/placeholder/${encodeURIComponent(id)}`, {
      method: "DELETE",
      auth: "required",
    }),

  discordServerName: async (invite: string, signal?: AbortSignal) => {
    const res = await request<{ guild?: { name?: string } }>(
      `https://discord.com/api/v10/invites/${encodeURIComponent(invite)}`,
      { signal }
    )
    return res.guild?.name ?? null
  },

  // -- Account ---------------------------------------------------------------
  login: (service: "google" | "discord" | "twitter", token: string) =>
    request<{ user: User; jwt: string }>(`${API}/v2/user/login`, {
      method: "POST",
      body: { service, token },
      auth: true,
    }),

  refreshSession: (signal?: AbortSignal) =>
    request<{ user: User; jwt: string }>(`${API}/v2/user/refresh`, {
      auth: "required",
      signal,
    }),

  favorites: (signal?: AbortSignal) =>
    request<FavoriteChannel[]>(`${API}/v2/users/favorites`, {
      auth: "required",
      signal,
    }),

  async favoritesLive(signal?: AbortSignal): Promise<Video[]> {
    const res = await request<Video[]>(`${API}/v2/users/live`, {
      query: { includePlaceholder: true },
      auth: "required",
      signal,
    })
    return normalizeLive(Array.isArray(res) ? res : [])
  },

  /** Offset-paginated: the favorites feed only exists on v2. */
  async favoritesVideos(
    query: VideoListQuery,
    offset: number,
    signal?: AbortSignal
  ): Promise<Video[]> {
    const res = await request<Video[] | { items: Video[] }>(
      `${API}/v2/users/videos`,
      { query: { ...query, offset }, auth: "required", signal }
    )
    return (Array.isArray(res) ? res : (res.items ?? [])).map((video) =>
      withMentionAdditions(video)
    )
  },

  editor: {
    topics: (signal?: AbortSignal) =>
      editorRequest<EditorTopic[]>("topics", Array.isArray, { signal }),
    saveTopic: (id: string, body: TopicWrite, signal?: AbortSignal) =>
      editorRequest<EditorTopic>(
        `topics/${encodeURIComponent(id)}`,
        (data) => typeof (data as EditorTopic).id === "string",
        { method: "PUT", body, signal }
      ),
    testRegex: (body: RegexTestRequest, signal?: AbortSignal) =>
      editorRequest<RegexTestResponse>(
        "regex/test",
        (data) => Array.isArray((data as RegexTestResponse).rows),
        { method: "POST", body, signal }
      ),
    refreshVideos: (ids: string[], signal?: AbortSignal) =>
      editorRequest<OpsResponse>("videos/refresh", hasResults, {
        method: "POST",
        body: { ids },
        signal,
      }),
    recrawlChannels: (ids: string[], signal?: AbortSignal) =>
      editorRequest<OpsResponse>("channels/recrawl", hasResults, {
        method: "POST",
        body: { ids },
        signal,
      }),
    videoTopics: (ids: string[], signal?: AbortSignal) =>
      editorRequest<VideoTopicsResponse>("videos/topics", hasVideoTopics, {
        method: "POST",
        body: { ids },
        signal,
      }),
    unsetVideoTopics: (ids: string[], signal?: AbortSignal) =>
      editorRequest<VideoTopicsResponse>(
        "videos/topics/unset",
        hasVideoTopics,
        { method: "POST", body: { ids }, signal }
      ),
    // Admin only.
    channels: (query: ChannelListQuery, signal?: AbortSignal) =>
      editorRequest<ChannelList>(
        "channels",
        (data) => Array.isArray((data as ChannelList).channels),
        { query: { ...query }, signal }
      ),
    channel: (id: string, signal?: AbortSignal) =>
      editorRequest<EditorChannel>(
        `channels/${encodeURIComponent(id)}`,
        isChannel,
        { signal }
      ),
    updateChannel: (id: string, body: ChannelPatch, signal?: AbortSignal) =>
      editorRequest<ChannelSaveResult>(
        `channels/${encodeURIComponent(id)}`,
        (data) => isChannel((data as ChannelSaveResult).channel),
        { method: "PATCH", body, signal }
      ),
    orgs: (signal?: AbortSignal) =>
      editorRequest<{ orgs: OrgSummary[] }>(
        "orgs",
        (data) => Array.isArray((data as { orgs: OrgSummary[] }).orgs),
        { signal }
      ),
    suborgs: (org: string, signal?: AbortSignal) =>
      editorRequest<{ suborgs: Suborg[] }>(
        "suborgs",
        (data) => Array.isArray((data as { suborgs: Suborg[] }).suborgs),
        { query: { org }, signal }
      ),
  },

  curation: {
    topics: (signal?: AbortSignal) =>
      request<{ id: string; count: number }[]>(`${API}/v2/topics`, { signal }),
    async topic(
      id: string,
      signal: AbortSignal
    ): Promise<{
      topic_id: string | null
      topic_approver_id: string | number | null
    }> {
      const result = await request<{
        topic_id?: string | null
        topic_approver_id?: string | number | null
      } | null>(`${API}/v2/videos/${encodeURIComponent(id)}/topic`, {
        query: { _curation: crypto.randomUUID() },
        signal,
      })
      if (
        !result ||
        !(result.topic_id === null || typeof result.topic_id === "string")
      )
        throw new Error("Invalid topic response")
      return {
        topic_id: result.topic_id,
        topic_approver_id: result.topic_approver_id ?? null,
      }
    },
    setTopics: (plan: TopicPlan, signal: AbortSignal) =>
      request<unknown>(`${API}/v2/topics/videos`, {
        method: "POST",
        body: plan,
        auth: "required",
        signal,
      }),
    async smartSnapshot(
      action: SmartActionId,
      body: SmartBody,
      signal: AbortSignal,
      knownVideos: readonly Video[] = [],
      verification = false
    ): Promise<SmartSnapshot> {
      const ids = [
        ...new Set([
          ...body.videoIds,
          ...(body.targetVideoId ? [body.targetVideoId] : []),
        ]),
      ]
      const videos: Video[] = []
      const mentions: Record<string, ChannelSummary[]> = {}
      if (
        isMentionSmartAction(action) &&
        (action !== "merge-participants" || verification)
      )
        videos.push(...knownVideos.filter((video) => ids.includes(video.id)))
      const toRead =
        verification && action === "merge-participants"
          ? []
          : ids.filter((id) => !videos.some((video) => video.id === id))
      if (toRead.length) {
        for (let offset = 0; offset < toRead.length; offset += 3) {
          const batch = await Promise.all(
            toRead.slice(offset, offset + 3).map(async (id) => {
              const video = await request<Video>(
                `${API}/v2/videos/${encodeURIComponent(id)}`,
                { query: { _curation: crypto.randomUUID() }, signal }
              )
              if (
                !video ||
                video.id !== id ||
                !video.channel?.id ||
                !video.type
              )
                throw new Error("videoMissing")
              return video
            })
          )
          videos.push(...batch)
        }
      }
      if (action === "merge-participants" && !verification) {
        for (let offset = 0; offset < body.videoIds.length; offset += 3) {
          await Promise.all(
            body.videoIds.slice(offset, offset + 3).map(async (id) => {
              const channels = await request<ChannelSummary[]>(
                `${API}/v2/videos/${encodeURIComponent(id)}/mentions`,
                { signal }
              )
              if (
                !Array.isArray(channels) ||
                channels.some((channel) => !channel?.id || !channel.type)
              )
                throw new Error("participantTypeUnknown")
              mentions[id] = channels
            })
          )
        }
      } else if (isMentionSmartAction(action)) {
        Object.assign(
          mentions,
          await api.curation.mentions([...body.videoIds], signal)
        )
      }
      return { videos, mentions }
    },
    async smart(
      action: SmartActionId,
      body: SmartBody,
      signal: AbortSignal
    ): Promise<unknown> {
      const response = await request<{ success: boolean; result: unknown }>(
        `${API}/v3/smart/${action}`,
        { method: "POST", body, auth: "required", signal }
      )
      if (
        !response ||
        response.success !== true ||
        !response.result ||
        typeof response.result !== "object"
      )
        throw new Error("Invalid smart response")
      return response.result
    },
    async mentions(
      ids: string[],
      signal?: AbortSignal
    ): Promise<Record<string, ChannelSummary[]>> {
      if (!ids.length) return {}
      const result = await request<Record<string, ChannelSummary[]>>(
        `${API}/v3/mentions/get`,
        {
          method: "POST",
          body: { ids },
          signal,
        }
      )
      if (!result || typeof result !== "object" || Array.isArray(result))
        throw new Error("Invalid mentions response")
      return Object.fromEntries(
        ids.map((id) => {
          const channels = result[id] ?? []
          if (
            !Array.isArray(channels) ||
            channels.some(
              (channel) => !channel || typeof channel.id !== "string"
            )
          )
            throw new Error("Invalid mentions response")
          return [id, channels]
        })
      )
    },
    /** Unlike the batched read, this includes each talent's photo. */
    videoMentions: (id: string, signal?: AbortSignal) =>
      request<ChannelSummary[]>(
        `${API}/v2/videos/${encodeURIComponent(id)}/mentions`,
        { signal }
      ),
    /** Resolves to how many were removed: 0 means they were not the caller's to remove. */
    removeMentions: async (
      videoId: string,
      channelIds: string[],
      signal?: AbortSignal
    ) =>
      Number(
        await request<unknown>(
          `${API}/v2/videos/${encodeURIComponent(videoId)}/mentions`,
          {
            method: "DELETE",
            body: { channel_ids: channelIds },
            auth: "required",
            signal,
          }
        )
      ) || 0,
    /** A unique query, so that this skips the route's URL-keyed cache. */
    comments: (id: string, signal?: AbortSignal) =>
      request<VideoComment[]>(
        `${API}/v2/videos/${encodeURIComponent(id)}/comments`,
        { query: { limit: 200, _curation: crypto.randomUUID() }, signal }
      ),
    /** A GET that crawls YouTube, so only ever call this for a deliberate click. */
    renewComments: (id: string, signal?: AbortSignal) =>
      request<unknown>(`${API}/v2/comments/renew/${encodeURIComponent(id)}`, {
        auth: "required",
        signal,
      }),
    addMention: (videoId: string, channelId: string, signal?: AbortSignal) =>
      request<unknown>(
        `${API}/v2/videos/${encodeURIComponent(videoId)}/mentions`,
        {
          method: "POST",
          body: { channel_id: channelId },
          auth: "required",
          signal,
        }
      ),
  },
}
