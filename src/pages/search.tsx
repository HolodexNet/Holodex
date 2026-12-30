import { useMemo, type ReactNode } from "react"
import { useInfiniteQuery, useQuery } from "@tanstack/react-query"
import { useSearchParams } from "react-router"

import { LoadMore } from "@/components/common/load-more"
import { SimpleSelect } from "@/components/common/simple-select"
import { ErrorMessage, StateMessage } from "@/components/common/state-message"
import { MagnifyingGlassIcon, XIcon } from "@/components/icons"
import {
  SearchFilterBar,
  SearchTextField,
} from "@/components/search/search-filters"
import { Button } from "@/components/ui/button"
import { TimestampComment } from "@/components/video/timestamp-comment"
import { VideoList, VideoListSkeleton } from "@/components/video/video-list"
import { ViewMenu } from "@/components/video/view-menu"
import { useDocumentTitle } from "@/hooks/use-document-title"
import { api, type SearchSort } from "@/lib/api"
import { intlLocale, useT } from "@/lib/i18n"
import { flattenPages } from "@/lib/queries"
import {
  COMMENT_SORT,
  hasCriteria,
  hasFilters,
  NO_FILTERS,
  parseSearchParams,
  SEARCH_SORTS,
  toSearchParams,
  toVideoSearchQuery,
  type SearchState,
} from "@/lib/search-query"
import type { Video } from "@/lib/types"
import { useSettings } from "@/stores/settings"

const PAGE_SIZE = 30
/** The search index refuses to page past this many results. */
const MAX_RESULTS = 10_000

/** Existing translations are reused where the old UI had the same order. */
const SORT_LABEL: Record<SearchSort, string> = {
  latest: "views.search.sort.newest",
  oldest: "views.search.sort.oldest",
  score: "views.search.sort.relevance",
  longest: "views.search.sort.longest",
  shortest: "views.search.sort.shortest",
  views: "views.search.sort.views",
}

export default function SearchPage() {
  const { t, lang } = useT()
  const [params, setParams] = useSearchParams()
  const state = useMemo(() => parseSearchParams(params), [params])
  const clipLangs = useSettings((s) => s.clipLangs)
  const mode = useSettings((s) => s.homeViewMode)
  const gridSize = useSettings((s) => s.gridSize)
  const scrollMode = useSettings((s) => s.scrollMode)

  const ready = hasCriteria(state)

  useDocumentTitle(state.text || t("component.search.searchLabel"))

  const update = (patch: Partial<SearchState>) =>
    setParams(toSearchParams({ ...state, ...patch }), { replace: true })

  const commentFilters = {
    comment: state.text,
    lang: state.langs ?? clipLangs,
    target: state.type === "all" ? ["stream", "clip"] : [state.type],
    vch: state.channels,
    org: state.orgs,
    topic: state.topics,
  }
  const videoFilters = toVideoSearchQuery(state, clipLangs)
  // Keyed on the filters alone, so paging and re-sorting never recount.
  const count = useQuery({
    queryKey: [
      "search-count",
      state.mode,
      state.mode === "comments" ? commentFilters : videoFilters,
    ],
    enabled: ready,
    queryFn: ({ signal }) =>
      state.mode === "comments"
        ? api.countComments(commentFilters, signal)
        : api.countVideos(videoFilters, signal),
    staleTime: 3 * 60_000,
  })

  const results = useInfiniteQuery({
    queryKey: ["search", state, state.type === "clip" ? clipLangs : null],
    enabled: ready,
    initialPageParam: 0,
    queryFn: async ({ pageParam, signal }) => {
      if (state.mode === "comments") {
        const items = await api.searchComments(
          { ...commentFilters, sort: COMMENT_SORT[state.sort] ?? "newest" },
          pageParam,
          PAGE_SIZE,
          signal
        )
        // The server pages by matching comment, then groups them by video.
        const matches = items.reduce(
          (sum, video) => sum + (video.comments?.length ?? 0),
          0
        )
        return { items, matches }
      }
      const items = await api.searchVideos(
        videoFilters,
        state.sort,
        pageParam,
        PAGE_SIZE,
        signal
      )
      return { items, matches: items.length }
    },
    getNextPageParam: (last, _pages, offset) => {
      const next = offset + PAGE_SIZE
      if (last.matches < PAGE_SIZE) return undefined
      // The video count can be out of date, so it must not end the list.
      const total = state.mode === "comments" ? count.data : undefined
      if (next >= Math.min(total ?? Infinity, MAX_RESULTS - PAGE_SIZE))
        return undefined
      return next
    },
    staleTime: 3 * 60_000,
  })

  const videos = useMemo(
    () => flattenPages(results.data?.pages),
    [results.data]
  )

  const sortOptions = SEARCH_SORTS.filter(
    (sort) => state.mode === "videos" || sort in COMMENT_SORT
  ).map((sort) => ({ value: sort, label: t(SORT_LABEL[sort]) }))

  let content: ReactNode
  if (!ready) {
    content = (
      <StateMessage
        icon={<MagnifyingGlassIcon />}
        title={t("views.search.promptTitle")}
        description={
          <>
            {t("views.search.promptDescription")}
            <br />
            {t("views.search.syntaxHint")}
          </>
        }
      />
    )
  } else if (results.isPending) {
    content = (
      <VideoListSkeleton
        mode={state.mode === "comments" ? "list" : mode}
        gridSize={gridSize}
        count={18}
      />
    )
  } else if (results.isError && !results.data) {
    content = (
      <ErrorMessage error={results.error} onRetry={() => results.refetch()} />
    )
  } else if (videos.length === 0) {
    content = (
      <StateMessage
        icon={<MagnifyingGlassIcon />}
        title={t("views.search.noResults")}
        description={t("views.search.noResultsHint")}
      >
        {hasFilters(state) && (
          <Button variant="outline" onClick={() => update(NO_FILTERS)}>
            <XIcon data-icon="inline-start" />
            {t("views.search.clearFilters")}
          </Button>
        )}
      </StateMessage>
    )
  } else {
    content = (
      <>
        {state.mode === "comments" ? (
          <VideoList
            scope={`search:${params.toString()}`}
            videos={videos}
            mode="list"
            className="xl:grid-cols-1"
            renderExtra={(video: Video) =>
              video.comments?.length ? (
                <ul className="mt-2 flex max-h-80 flex-col gap-2 overflow-y-auto">
                  {video.comments.map((comment) => (
                    <TimestampComment
                      key={comment.comment_key}
                      videoId={video.id}
                      comment={comment}
                    />
                  ))}
                </ul>
              ) : null
            }
          />
        ) : (
          <VideoList
            scope={`search:${params.toString()}`}
            videos={videos}
            mode={mode}
            gridSize={gridSize}
          />
        )}
        <LoadMore
          hasMore={!!results.hasNextPage}
          loading={results.isFetchingNextPage}
          onLoadMore={() => void results.fetchNextPage()}
          auto={scrollMode}
        />
      </>
    )
  }

  return (
    <div className="flex flex-1 flex-col gap-4 px-3 pt-4 pb-8 md:px-6">
      <div role="search" className="flex flex-col gap-3">
        <SearchTextField state={state} update={update} />
        <SearchFilterBar state={state} update={update} />
      </div>
      {ready && (
        <div className="flex min-h-9 items-center gap-1 border-t pt-3">
          <p
            className="mr-auto text-sm text-muted-foreground tabular-nums"
            aria-live="polite"
          >
            {results.data &&
              count.data !== undefined &&
              t("views.search.resultCount", [
                count.data.toLocaleString(intlLocale(lang)),
              ])}
          </p>
          <SimpleSelect<SearchSort>
            size="sm"
            variant="text"
            aria-label={t("views.search.sortByLabel")}
            value={state.sort}
            onChange={(sort) => update({ sort })}
            options={sortOptions}
          />
          {state.mode === "videos" && <ViewMenu />}
        </div>
      )}
      <div className="flex flex-1 flex-col">{content}</div>
    </div>
  )
}
