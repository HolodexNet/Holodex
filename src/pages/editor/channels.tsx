import { useEffect, useEffectEvent, useRef, useState } from "react"
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query"
import { useBlocker, useSearchParams } from "react-router"
import { toast } from "sonner"
import { cn } from "cn"

import { SimpleSelect } from "@/components/common/simple-select"
import { StateMessage } from "@/components/common/state-message"
import { ChannelPanel } from "@/components/editor/channels/channel-panel"
import {
  ChannelRows,
  Pagination,
} from "@/components/editor/channels/channel-list"
import { OrgPicker } from "@/components/editor/channels/org-picker"
import { editorApi, errorMessage } from "@/components/editor/client"
import { ConfirmDialog } from "@/components/editor/confirm-dialog"
import {
  ArrowDownIcon,
  ArrowUpIcon,
  ArrowsClockwiseIcon,
  MagnifyingGlassIcon,
  UsersThreeIcon,
  WarningIcon,
  XIcon,
} from "@/components/icons"
import { Button } from "@/components/ui/button"
import { cardVariants } from "@/components/ui/card"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group"
import { Kbd } from "@/components/ui/kbd"
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetTitle,
} from "@/components/ui/sheet"
import { Skeleton } from "@/components/ui/skeleton"
import { segmentedItemVariants, segmentedListClass } from "@/components/ui/tabs"
import { useDebounced } from "@/hooks/use-debounced"
import { useIsWide } from "@/hooks/use-is-wide"
import { ApiError } from "@/lib/api"
import {
  changedFields,
  channelTitle,
  editDraft,
  patchOf,
  searchTerm,
  type ChannelDraft,
} from "@/lib/editor/channel-draft"
import type {
  ChannelList,
  ChannelListQuery,
  ChannelPatch,
  ChannelSort,
  ChannelStatus,
  ChannelView,
  EditorChannel,
} from "@/lib/editor/types"

const PAGE_SIZE = 50
const VIEWS: { value: ChannelView; label: string }[] = [
  { value: "vtuber", label: "VTubers" },
  { value: "ungrouped", label: "Ungrouped" },
  { value: "subber", label: "Clippers" },
]
const STATUSES: { value: ChannelStatus; label: string }[] = [
  { value: "all", label: "Any status" },
  { value: "active", label: "Active" },
  { value: "inactive", label: "Inactive" },
]
const SORTS: { value: ChannelSort; label: string }[] = [
  { value: "subscribers", label: "Subscribers" },
  { value: "videos", label: "Videos" },
  { value: "name", label: "Name" },
  { value: "added", label: "Date added" },
]
const channelKey = (id: string | null) => ["editor", "channel", id] as const

export default function ChannelsTool() {
  const queryClient = useQueryClient()
  const [params, setParams] = useSearchParams()
  const [node, setNode] = useState<HTMLDivElement | null>(null)
  const wide = useIsWide(node, 880)

  const view = VIEWS.find((v) => v.value === params.get("view"))?.value
  const activeView = view ?? "vtuber"
  const status =
    STATUSES.find((s) => s.value === params.get("status"))?.value ?? "all"
  const org = activeView === "vtuber" ? params.get("org") : null
  // New channels are the ones waiting for an org, so they lead that tab.
  const defaultSort = activeView === "ungrouped" ? "added" : "subscribers"
  const sorts: typeof SORTS =
    activeView === "vtuber"
      ? [{ value: "group", label: org ? "Group" : "Organization" }, ...SORTS]
      : SORTS
  const sort =
    sorts.find((s) => s.value === params.get("sort"))?.value ?? defaultSort
  const order =
    params.get("order") === "asc" || params.get("order") === "desc"
      ? (params.get("order") as "asc" | "desc")
      : sort === "name" || sort === "group"
        ? "asc"
        : "desc"
  const page = Math.max(Number(params.get("page")) || 1, 1)
  const selectedId = params.get("channel")

  const patchParams = (
    changes: Record<string, string | null>,
    replace = true
  ) =>
    setParams(
      (previous) => {
        const next = new URLSearchParams(previous)
        for (const [key, value] of Object.entries(changes)) {
          if (value) next.set(key, value)
          else next.delete(key)
        }
        return next
      },
      { replace }
    )

  const [search, setSearch] = useState(() => params.get("q") ?? "")
  const q = searchTerm(useDebounced(search, 250))
  const syncSearch = useEffectEvent((term: string) => {
    if (term !== (params.get("q") ?? ""))
      patchParams({ q: term || null, page: null })
  })
  useEffect(() => syncSearch(q), [q])

  const listQuery: ChannelListQuery = {
    view: activeView,
    q: q || undefined,
    org: org ?? undefined,
    status,
    sort,
    order,
    offset: (page - 1) * PAGE_SIZE,
    limit: PAGE_SIZE,
  }
  const list = useQuery({
    queryKey: ["editor", "channels", listQuery],
    queryFn: ({ signal }) => editorApi.channels(listQuery, signal),
    placeholderData: keepPreviousData,
  })
  const orgs = useQuery({
    queryKey: ["editor", "orgs"],
    queryFn: ({ signal }) => editorApi.orgs(signal),
    staleTime: 5 * 60_000,
  })
  const rows = list.data?.channels ?? []
  const detail = useQuery({
    queryKey: channelKey(selectedId),
    queryFn: ({ signal }) => editorApi.channel(selectedId!, signal),
    enabled: !!selectedId,
    placeholderData: () => rows.find((row) => row.id === selectedId),
  })
  const channel = selectedId ? detail.data : undefined

  const [edit, setEdit] = useState<{ id: string | null; draft: ChannelDraft }>({
    id: null,
    draft: {},
  })
  const draft = edit.id === selectedId ? edit.draft : {}
  const dirty = !!channel && changedFields(channel, draft).length > 0

  // Read by the blocker, which must see a save or discard before the next render.
  const dirtyRef = useRef(false)
  useEffect(() => {
    dirtyRef.current = dirty
  }, [dirty])
  const selectedRef = useRef(selectedId)
  useEffect(() => {
    selectedRef.current = selectedId
  }, [selectedId])

  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      dirtyRef.current &&
      (currentLocation.pathname !== nextLocation.pathname ||
        new URLSearchParams(currentLocation.search).get("channel") !==
          new URLSearchParams(nextLocation.search).get("channel"))
  )
  useEffect(() => {
    if (!dirty) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener("beforeunload", warn)
    return () => window.removeEventListener("beforeunload", warn)
  }, [dirty])

  const select = (id: string | null) => {
    // One history entry for opening the panel, so Back closes it.
    if (id !== selectedId) patchParams({ channel: id }, !!selectedId)
  }
  const discard = () => {
    dirtyRef.current = false
    setEdit({ id: null, draft: {} })
    save.reset()
  }

  // After an org is assigned in Ungrouped, move on to the next one waiting.
  const nextId = () => {
    const index = rows.findIndex((row) => row.id === selectedId)
    return index < 0 ? null : (rows[index + 1] ?? rows[index - 1])?.id
  }
  const advances = activeView === "ungrouped" && !!draft.org && !!nextId()

  const save = useMutation({
    mutationFn: (request: {
      id: string
      patch: ChannelPatch
      title: string
      next: string | null | undefined
    }) => editorApi.updateChannel(request.id, request.patch),
    onSuccess: ({ channel: saved, retagged_videos }, { id, title, next }) => {
      queryClient.setQueryData<EditorChannel>(channelKey(id), saved)
      queryClient.setQueriesData<ChannelList>(
        { queryKey: ["editor", "channels"] },
        (data) =>
          data && {
            ...data,
            channels: data.channels.map((row) => (row.id === id ? saved : row)),
          }
      )
      for (const key of ["channels", "orgs", "suborgs"])
        void queryClient.invalidateQueries({ queryKey: ["editor", key] })
      toast.success(
        retagged_videos
          ? `Saved ${title}. ${retagged_videos.toLocaleString("en")} videos queued for analysis.`
          : `Saved ${title}.`
      )
      if (selectedRef.current !== id) return
      dirtyRef.current = false
      setEdit({ id: null, draft: {} })
      if (next) patchParams({ channel: next })
    },
    onError: (error, { id }) => {
      // Show what is stored now, keeping the draft, so saving again is a choice.
      if (error instanceof ApiError && error.status === 409) {
        const { current } = error.body as { current: EditorChannel }
        queryClient.setQueryData<EditorChannel>(channelKey(id), current)
      }
    },
  })

  const submit = () => {
    if (!channel || !dirty || save.isPending) return
    save.mutate({
      id: channel.id,
      patch: patchOf(channel, draft),
      title: channelTitle(channel),
      next: advances ? nextId() : null,
    })
  }

  const searchRef = useRef<HTMLInputElement>(null)
  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
      event.preventDefault()
      // Goes through the form, which refuses invalid values.
      document
        .querySelector<HTMLFormElement>("[data-channel-panel] form")
        ?.requestSubmit()
      return
    }
    const typing = (event.target as HTMLElement).closest(
      "input, textarea, [contenteditable], [role=dialog]"
    )
    if (event.key === "/" && !typing) {
      event.preventDefault()
      searchRef.current?.focus()
    }
  })
  useEffect(() => {
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [])

  const sortBy = (next: ChannelSort) =>
    patchParams({ sort: next, order: null, page: null })
  const flipOrder = () =>
    patchParams({ sort, order: order === "asc" ? "desc" : "asc", page: null })

  const filtered = !!(q || org || status !== "all")
  const clearFilters = () => {
    setSearch("")
    patchParams({ q: null, org: null, status: null, page: null })
  }

  const panel = channel ? (
    <ChannelPanel
      channel={channel}
      draft={draft}
      orgs={orgs.data?.orgs ?? []}
      saving={save.isPending}
      error={
        save.isError && save.variables.id === channel.id
          ? save.error instanceof ApiError && save.error.status === 409
            ? "Someone else changed this channel. The form now shows their values as the old ones; save again to overwrite them."
            : errorMessage(save.error)
          : null
      }
      saveLabel={advances ? "Save & next" : "Save"}
      onChange={(change) => {
        setEdit({
          id: channel.id,
          draft: editDraft(channel, draft, change),
        })
      }}
      onUndo={(field) => {
        const next = { ...draft }
        delete next[field]
        // Undoing the org brings its group back with it.
        if (field === "org") delete next.suborg
        setEdit({ id: channel.id, draft: next })
      }}
      onDiscard={discard}
      onSave={submit}
    />
  ) : detail.isError ? (
    <StateMessage
      icon={<WarningIcon />}
      title="Couldn't load this channel"
      description={errorMessage(detail.error)}
    >
      <Button variant="outline" onClick={() => void detail.refetch()}>
        Retry
      </Button>
    </StateMessage>
  ) : selectedId ? (
    <div role="status" aria-label="Loading channel" className="grid gap-4 p-5">
      <Skeleton className="h-20" />
      <Skeleton className="h-6 w-48" />
      <Skeleton className="h-16" />
      <Skeleton className="h-40" />
    </div>
  ) : (
    <StateMessage
      icon={<UsersThreeIcon />}
      title="Pick a channel to edit"
      description="Choose one from the list, then use ↑ and ↓ to move through it."
    />
  )

  return (
    <div ref={setNode} className="mx-auto max-w-7xl">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div>
          <p className="text-xl font-semibold tracking-tight">Channels</p>
          <p className="text-sm text-muted-foreground">
            The VTubers and clippers Holodex indexes.
          </p>
        </div>
        <div
          role="group"
          aria-label="Channel type"
          className={segmentedListClass}
        >
          {VIEWS.map((tab) => (
            <button
              key={tab.value}
              type="button"
              aria-pressed={tab.value === activeView}
              onClick={() =>
                patchParams({
                  view: tab.value === "vtuber" ? null : tab.value,
                  org: null,
                  sort: null,
                  order: null,
                  page: null,
                })
              }
              className={cn(
                segmentedItemVariants({ active: tab.value === activeView }),
                "py-1.5"
              )}
            >
              {tab.label}
              {list.data && (
                <span
                  className={cn(
                    "ml-1.5 text-xs tabular-nums",
                    tab.value === "ungrouped" && list.data.counts.ungrouped
                      ? "text-amber-700 dark:text-amber-400"
                      : "text-muted-foreground"
                  )}
                >
                  {list.data.counts[tab.value].toLocaleString("en")}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>

      <div
        className={cn(
          "grid items-start gap-4",
          wide && "grid-cols-[minmax(0,1fr)_minmax(21rem,25rem)]"
        )}
      >
        <div className={cn(cardVariants({ radius: "2xl" }), "overflow-hidden")}>
          <div className="flex flex-wrap items-center gap-2 border-b p-3">
            <InputGroup className="min-w-52 flex-1">
              <InputGroupAddon>
                <MagnifyingGlassIcon />
              </InputGroupAddon>
              <InputGroupInput
                ref={searchRef}
                aria-label="Search channels"
                placeholder="Name, handle, link or channel ID"
                autoComplete="off"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Escape") setSearch("")
                }}
              />
              <InputGroupAddon align="inline-end">
                {search ? (
                  <InputGroupButton
                    size="icon-xs"
                    aria-label="Clear search"
                    onClick={() => setSearch("")}
                  >
                    <XIcon />
                  </InputGroupButton>
                ) : (
                  <Kbd>/</Kbd>
                )}
              </InputGroupAddon>
            </InputGroup>
            {activeView === "vtuber" && (
              <OrgPicker
                aria-label="Filter by organization"
                className="w-44"
                orgs={orgs.data?.orgs ?? []}
                value={org}
                emptyLabel="All organizations"
                onChange={(next) => patchParams({ org: next, page: null })}
              />
            )}
            <SimpleSelect
              aria-label="Filter by status"
              value={status}
              options={STATUSES}
              onChange={(next) =>
                patchParams({
                  status: next === "all" ? null : next,
                  page: null,
                })
              }
            />
            <div className="flex items-center gap-1">
              <SimpleSelect
                aria-label="Sort by"
                value={sort}
                options={sorts}
                onChange={sortBy}
              />
              <Button
                variant="ghost"
                size="icon"
                aria-label={
                  order === "asc" ? "Sorted ascending" : "Sorted descending"
                }
                title="Reverse the order"
                onClick={flipOrder}
              >
                {order === "asc" ? <ArrowUpIcon /> : <ArrowDownIcon />}
              </Button>
            </div>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Refresh list"
              title="Refresh list"
              disabled={list.isFetching}
              onClick={() => void list.refetch()}
            >
              <ArrowsClockwiseIcon
                className={cn(list.isFetching && "animate-spin")}
              />
            </Button>
          </div>

          {list.isError ? (
            <StateMessage
              icon={<WarningIcon />}
              title="Couldn't load channels"
              description={errorMessage(list.error)}
            >
              <Button variant="outline" onClick={() => void list.refetch()}>
                Retry
              </Button>
            </StateMessage>
          ) : (
            <>
              <ChannelRows
                view={activeView}
                inOrg={!!org}
                channels={rows}
                selected={selectedId}
                onSelect={select}
                sort={sort}
                order={order}
                onSort={(next) => (next === sort ? flipOrder() : sortBy(next))}
                loading={list.isPending}
                stale={list.isPlaceholderData}
              />
              {list.data && !rows.length && (
                <StateMessage
                  title={
                    filtered
                      ? "No channels match"
                      : activeView === "ungrouped"
                        ? "Every VTuber has an organization"
                        : "No channels yet"
                  }
                  description={
                    filtered
                      ? "Try another spelling, or check the other tabs' counts."
                      : undefined
                  }
                >
                  {filtered && (
                    <Button variant="outline" onClick={clearFilters}>
                      Clear filters
                    </Button>
                  )}
                </StateMessage>
              )}
              {list.data && (
                <Pagination
                  page={page}
                  pageSize={PAGE_SIZE}
                  total={list.data.total}
                  onPage={(next) =>
                    patchParams({ page: next > 1 ? String(next) : null })
                  }
                />
              )}
            </>
          )}
        </div>

        {wide && (
          <aside
            data-channel-panel
            aria-label="Channel details"
            className={cn(
              cardVariants({ radius: "2xl" }),
              "sticky top-[calc(var(--header-height)+1rem)] flex max-h-[calc(100dvh-var(--header-height)-2rem)] flex-col overflow-hidden"
            )}
          >
            {panel}
          </aside>
        )}
      </div>

      {!wide && (
        <Sheet
          open={!!selectedId}
          onOpenChange={(open) => {
            // The discard question is outside the sheet; answering it is not a dismissal.
            if (!open && blocker.state !== "blocked") select(null)
          }}
        >
          <SheetContent
            data-channel-panel
            showCloseButton={false}
            className="data-[side=right]:w-full data-[side=right]:sm:max-w-md"
          >
            <SheetTitle className="sr-only">Channel details</SheetTitle>
            {panel}
            {/* Solid, because it sits over the channel's banner. */}
            <SheetClose
              aria-label="Close"
              render={
                <Button
                  variant="secondary"
                  size="icon-sm"
                  className="absolute top-3 right-3"
                />
              }
            >
              <XIcon />
            </SheetClose>
          </SheetContent>
        </Sheet>
      )}

      <ConfirmDialog
        open={blocker.state === "blocked"}
        title="Discard unsaved changes?"
        description={
          channel
            ? `Your edits to ${channelTitle(channel)} haven't been saved.`
            : undefined
        }
        confirmLabel="Discard"
        destructive
        onClose={() => blocker.reset?.()}
        onConfirm={() => {
          discard()
          blocker.proceed?.()
        }}
      />
    </div>
  )
}
