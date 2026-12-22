import { useEffect, useEffectEvent, useState } from "react"
import {
  keepPreviousData,
  useInfiniteQuery,
  useQuery,
  useQueryClient,
  type InfiniteData,
} from "@tanstack/react-query"
import { useBlocker, useSearchParams } from "react-router"
import { cn } from "cn"

import { ApplyBar } from "@/components/editor/apply-topic"
import { editorApi, errorMessage, mocked } from "@/components/editor/client"
import { ConfirmDialog } from "@/components/editor/confirm-dialog"
import { ResultsTable } from "@/components/editor/results-table"
import { SaveTopicDialog, TOPICS_KEY } from "@/components/editor/save-topic"
import { TestTitles } from "@/components/editor/test-titles"
import { TopicPicker } from "@/components/editor/topic-picker"
import { SimpleSelect } from "@/components/common/simple-select"
import { Button } from "@/components/ui/button"
import { Callout } from "@/components/ui/callout"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { EmptyNote } from "@/components/ui/empty"
import { Input } from "@/components/ui/input"
import { Kbd } from "@/components/ui/kbd"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import { Textarea } from "@/components/ui/textarea"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { ApiError } from "@/lib/api"
import {
  draftRules,
  readDraft,
  SINCE_OPTIONS,
  testRequest,
  TEST_VIEWS,
  VIDEO_KINDS,
  writeDraft,
  type LabDraft,
  type TestSamples,
} from "@/lib/editor/lab-state"
import type {
  EditorTopic,
  RegexTestRequest,
  RegexTestResponse,
  TestRow,
  TestView,
  VideoKind,
} from "@/lib/editor/types"
import { useOrgs } from "@/lib/queries"

const PAGE_SIZE = 40
const MAX_PATTERN = 2000
const HISTORY_KEY = "holodex-v3/editor-history"
const samplesKey = (topic: string | null) =>
  `holodex-v3/editor-samples/${topic ?? ""}`

const IS_MAC = /Mac|iP(hone|ad)/.test(navigator.platform)
const MOD = IS_MAC ? "⌘" : "Ctrl"

const VIEW_LABELS: Record<TestView, string> = {
  all: "All",
  untagged: "No topic",
  same: "Same topic",
  other: "Other topic",
  gained: "Gained",
  lost: "Lost",
}

const CHEAT_SHEET = [
  ["\\y", "Word boundary"],
  ["\\Y", "Not a word boundary"],
  ["\\m  \\M", "Start, end of a word"],
  ["(?:…)", "Group without capturing"],
  ["(?!…)", "Not followed by"],
  ["\\d  \\s", "Digit, whitespace"],
  ["\\b", "Backspace here, not a word boundary. Use \\y"],
]

function readStored<T>(key: string, fallback: T): T {
  try {
    return (JSON.parse(localStorage.getItem(key) ?? "null") as T) ?? fallback
  } catch {
    return fallback
  }
}

function store(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Full or blocked storage only loses the convenience.
  }
}

interface Run {
  /** Rerunning an unchanged draft still has to fetch again. */
  id: number
  request: RegexTestRequest
  /** Kept to tell when the draft has moved on, since dates move by themselves. */
  signature: string
}

export default function RegexLab() {
  const client = useQueryClient()
  const [params, setParams] = useSearchParams()
  const [draft, setDraft] = useState(() => readDraft(params))
  const [samplesByTopic, setSamples] = useState<Record<string, TestSamples>>({})
  const [run, setRun] = useState<Run | null>(null)
  const [history, setHistory] = useState(() =>
    readStored<string[]>(HISTORY_KEY, [])
  )
  const [selected, setSelected] = useState<ReadonlyMap<string, TestRow>>(
    new Map()
  )
  const [saving, setSaving] = useState(false)
  const [switching, setSwitching] = useState<{ topic: string | null } | null>(
    null
  )

  const topics = useQuery({
    queryKey: TOPICS_KEY,
    queryFn: ({ signal }) => editorApi.topics(signal),
    // A silent refetch would move the baseline a save is checked against.
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  })
  const orgs = useOrgs()

  const { topic } = draft
  const saved = topics.data?.find((entry) => entry.id === topic)
  const { pattern, significance } = draftRules(draft, saved)
  // Until the topics arrive there is nothing to compare a draft against.
  const ready = !topic || topics.isSuccess
  const dirty =
    !!topic &&
    ready &&
    (pattern !== (saved?.regex_hint ?? "") ||
      significance !== (saved?.significance ?? null))
  const samples =
    samplesByTopic[topic ?? ""] ??
    readStored<TestSamples>(samplesKey(topic), { match: "", reject: "" })

  const patch = (next: Partial<LabDraft>) =>
    setDraft((current) => ({ ...current, ...next }))

  // A link reproduces the test, so the address follows the draft.
  useEffect(() => {
    const timer = setTimeout(() => {
      const next = writeDraft(draft)
      if (mocked) next.set("mock", "1")
      if (next.toString() !== window.location.search.slice(1))
        setParams(next, { replace: true, preventScrollReset: true })
    }, 300)
    return () => clearTimeout(timer)
  }, [draft, setParams])

  const signatureOf = (value: LabDraft) =>
    JSON.stringify(testRequest(value, saved, samples, 0))
  const outOfDate = !!run && run.signature !== signatureOf(draft)

  const view: TestView =
    (!topic && !["all", "untagged"].includes(draft.view)) ||
    // Gained and lost compare against the saved regex, which has to differ.
    (["gained", "lost"].includes(draft.view) &&
      (!saved?.regex_hint || run?.request.pattern === saved.regex_hint))
      ? "all"
      : draft.view

  const queryKey = ["editor", "test", run?.id, run?.request, view]
  const results = useInfiniteQuery({
    queryKey,
    queryFn: ({ pageParam, signal }) =>
      editorApi.testRegex(
        { ...run!.request, view, limit: PAGE_SIZE, offset: pageParam },
        signal
      ),
    enabled: !!run,
    initialPageParam: 0,
    getNextPageParam: (last, pages) => {
      const loaded = pages.reduce((sum, page) => sum + page.rows.length, 0)
      return last.rows.length && loaded < last.counts[view] ? loaded : undefined
    },
    placeholderData: keepPreviousData,
    staleTime: Infinity,
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  })
  const first = results.data?.pages[0]
  const rows = results.data?.pages.flatMap((page) => page.rows) ?? []
  const loading = results.isFetching && !results.isFetchingNextPage
  const badPattern =
    results.error instanceof ApiError && results.error.status === 400

  const canRun =
    ready && pattern.length > 0 && pattern.length <= MAX_PATTERN && !saving

  const start = () => {
    if (!canRun) return
    setSelected(new Map())
    setRun({
      id: Date.now(),
      request: testRequest(draft, saved, samples, Date.now()),
      signature: signatureOf(draft),
    })
    const next = [pattern, ...history.filter((entry) => entry !== pattern)]
    setHistory(next.slice(0, 20))
    store(HISTORY_KEY, next.slice(0, 20))
  }

  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (!(IS_MAC ? event.metaKey : event.ctrlKey)) return
    if (event.key === "Enter") {
      event.preventDefault()
      start()
    } else if (event.key.toLowerCase() === "s") {
      event.preventDefault()
      if (dirty) setSaving(true)
    }
  })
  useEffect(() => {
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [])

  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      dirty && currentLocation.pathname !== nextLocation.pathname
  )
  useEffect(() => {
    if (!dirty) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener("beforeunload", warn)
    return () => window.removeEventListener("beforeunload", warn)
  }, [dirty])

  const switchTopic = (next: string | null) => {
    const exists = topics.data?.some((entry) => entry.id === next)
    // Naming a new topic keeps a pattern typed in the plain tester.
    patch(
      !topic && next && !exists
        ? { topic: next }
        : { topic: next, pattern: null, significance: undefined }
    )
    setRun(null)
    setSelected(new Map())
    setSwitching(null)
  }
  const pickTopic = (next: string | null) => {
    if (next === topic) return
    const exists = topics.data?.some((entry) => entry.id === next)
    const losing = topic ? dirty : !!draft.pattern && (!next || exists)
    if (losing) setSwitching({ topic: next })
    else switchTopic(next)
  }

  const select = (changed: TestRow[], checked: boolean) =>
    setSelected((current) => {
      const next = new Map(current)
      for (const row of changed)
        if (checked) next.set(row.id, row)
        else next.delete(row.id)
      return next
    })

  const tagged = (now: Map<string, string | null>) => {
    client.setQueriesData<InfiniteData<RegexTestResponse, number>>(
      { queryKey: ["editor", "test"] },
      (data) =>
        data && {
          ...data,
          pages: data.pages.map((page) => ({
            ...page,
            rows: page.rows.map((row) =>
              now.has(row.id)
                ? { ...row, current_topic_id: now.get(row.id)! }
                : row
            ),
          })),
        }
    )
  }

  const compares =
    !!saved?.regex_hint && !!run && run.request.pattern !== saved.regex_hint
  const impact =
    first && !outOfDate && !results.isPlaceholderData && saved?.regex_hint
      ? { gained: first.counts.gained, lost: first.counts.lost }
      : null

  return (
    <div className="flex flex-col gap-4">
      {topics.isError && (
        <Callout tone="destructive" className="items-center">
          <span className="flex-1">{errorMessage(topics.error)}</span>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void topics.refetch()}
          >
            Try again
          </Button>
        </Callout>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <label htmlFor="lab-topic" className="text-sm font-medium">
          Topic
        </label>
        <TopicPicker
          id="lab-topic"
          topics={topics.data ?? []}
          value={topic}
          onChange={pickTopic}
        />
        {topic && (
          <>
            <label className="flex items-center gap-2 text-sm font-medium">
              Significance
              <Input
                type="number"
                className="w-20 tabular-nums"
                disabled={!ready}
                value={significance ?? ""}
                onChange={(event) =>
                  patch({
                    significance:
                      event.target.value === ""
                        ? null
                        : Number(event.target.value),
                  })
                }
              />
            </label>
            <div className="ml-auto flex items-center gap-2">
              {dirty && (
                <span className="text-sm text-muted-foreground">
                  Unsaved changes
                </span>
              )}
              <Button
                variant="ghost"
                disabled={!dirty}
                onClick={() =>
                  patch({ pattern: null, significance: undefined })
                }
              >
                Revert
              </Button>
              <Button disabled={!dirty} onClick={() => setSaving(true)}>
                Save
              </Button>
            </div>
          </>
        )}
      </div>

      <div className="grid gap-1.5">
        <Textarea
          aria-label="Regular expression"
          aria-invalid={badPattern || pattern.length > MAX_PATTERN}
          spellCheck={false}
          autoCapitalize="off"
          className="font-mono"
          placeholder="Postgres regular expression, e.g. メン限|\ymember\y"
          disabled={!ready}
          value={pattern}
          onChange={(event) => patch({ pattern: event.target.value })}
        />
        {badPattern && (
          <p role="alert" className="font-mono text-xs text-destructive">
            {errorMessage(results.error)}
          </p>
        )}
        {pattern.length > MAX_PATTERN && (
          <p role="alert" className="text-xs text-destructive">
            {pattern.length} characters; the limit is {MAX_PATTERN}.
          </p>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <SimpleSelect
          aria-label="Org"
          size="sm"
          value={draft.org}
          onChange={(org) => patch({ org })}
          options={[
            { value: "", label: "All orgs" },
            ...(orgs.data ?? []).map((org) => ({
              value: org.name,
              label: org.name,
            })),
          ]}
        />
        <ToggleGroup
          aria-label="Video types"
          variant="outline"
          size="sm"
          spacing={1}
          multiple
          value={draft.types}
          onValueChange={(types) => {
            // At least one type, or there is nothing to search.
            if (types.length)
              patch({
                types: VIDEO_KINDS.filter((kind) =>
                  types.includes(kind)
                ) as VideoKind[],
              })
          }}
        >
          {VIDEO_KINDS.map((kind) => (
            <ToggleGroupItem key={kind} value={kind} className="capitalize">
              {kind}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <SimpleSelect
          aria-label="Since"
          size="sm"
          value={draft.since}
          onChange={(since) => patch({ since })}
          options={SINCE_OPTIONS.map((option) => ({ ...option }))}
        />
        <div className="ml-auto flex items-center gap-2">
          <Popover>
            <PopoverTrigger render={<Button variant="ghost" size="sm" />}>
              Regex help
            </PopoverTrigger>
            <PopoverContent align="end" className="w-80">
              <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
                {CHEAT_SHEET.map(([token, meaning]) => (
                  <div key={token} className="contents">
                    <dt className="font-mono whitespace-pre">{token}</dt>
                    <dd className="text-muted-foreground">{meaning}</dd>
                  </div>
                ))}
              </dl>
            </PopoverContent>
          </Popover>
          <DropdownMenu>
            <DropdownMenuTrigger
              disabled={!history.length}
              render={<Button variant="ghost" size="sm" />}
            >
              History
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-96">
              {history.map((entry) => (
                <DropdownMenuItem
                  key={entry}
                  onClick={() => patch({ pattern: entry })}
                >
                  <span className="truncate font-mono text-xs">{entry}</span>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
          <Button disabled={!canRun} onClick={start}>
            {loading && <Spinner />}
            Run
            <Kbd className="bg-primary-foreground/20 text-primary-foreground">
              {MOD} ↵
            </Kbd>
          </Button>
        </div>
      </div>

      <TestTitles
        samples={samples}
        onChange={(next) => {
          setSamples((all) => ({ ...all, [topic ?? ""]: next }))
          store(samplesKey(topic), next)
        }}
        tested={run?.request.samples ?? []}
        results={first?.samples}
      />

      {!run ? (
        <EmptyNote>
          Write a pattern and run it to see which videos it matches
          {topic ? ` and whether ${topic} would win them` : ""}.
        </EmptyNote>
      ) : results.isError && !results.data ? (
        !badPattern && (
          <Callout tone="destructive" role="alert" className="items-center">
            <span className="flex-1">
              {results.error instanceof ApiError && results.error.status === 504
                ? "The query took too long. Narrow “Since” or simplify the pattern."
                : errorMessage(results.error)}
            </span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => void results.refetch()}
            >
              Try again
            </Button>
          </Callout>
        )
      ) : !first ? (
        <div className="grid gap-2" role="status" aria-label="Running">
          {Array.from({ length: 8 }, (_, index) => (
            <Skeleton key={index} className="h-11" />
          ))}
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <ToggleGroup
              aria-label="View"
              size="sm"
              spacing={1}
              value={[view]}
              onValueChange={(next) => {
                if (next[0]) patch({ view: next[0] as TestView })
              }}
            >
              {TEST_VIEWS.filter(
                (name) => topic || name === "all" || name === "untagged"
              ).map((name) => {
                const disabled =
                  (name === "gained" || name === "lost") && !compares
                return (
                  <ToggleGroupItem
                    key={name}
                    value={name}
                    disabled={disabled}
                    title={
                      disabled
                        ? "Change the saved regex and run to compare"
                        : undefined
                    }
                  >
                    {VIEW_LABELS[name]}
                    {!disabled && (
                      <span className="text-muted-foreground tabular-nums">
                        {first.counts[name]}
                      </span>
                    )}
                  </ToggleGroupItem>
                )
              })}
            </ToggleGroup>
            <p
              className="ml-auto text-xs text-muted-foreground tabular-nums"
              aria-live="polite"
            >
              {outOfDate && (
                <span className="mr-2 font-medium text-amber-700 dark:text-amber-400">
                  Out of date
                </span>
              )}
              {first.counts.all} matches{" "}
              {run.request.since ? `since ${run.request.since}` : "of all time"}{" "}
              · {first.took_ms} ms
            </p>
          </div>

          <div
            className={cn(
              "overflow-x-auto transition-opacity lg:overflow-x-visible",
              loading && "opacity-50"
            )}
            aria-busy={loading}
          >
            <ResultsTable
              rows={rows}
              topic={run.request.topic_id ?? null}
              selected={selected}
              onSelect={select}
            />
          </div>
          {!rows.length && <EmptyNote>No videos in this view.</EmptyNote>}
          {results.isError && (
            <p role="alert" className="text-sm text-destructive">
              {errorMessage(results.error)}
            </p>
          )}
          {results.hasNextPage && (
            <Button
              variant="outline"
              className="self-center"
              disabled={results.isFetching}
              onClick={() => void results.fetchNextPage()}
            >
              {results.isFetchingNextPage && <Spinner />}
              Load more
            </Button>
          )}
          {topic && selected.size > 0 && (
            <ApplyBar
              topic={topic}
              unsaved={!saved}
              // The table's copy is current after an Undo; the selected one isn't.
              rows={[...selected.values()].map(
                (row) => rows.find((entry) => entry.id === row.id) ?? row
              )}
              onClear={() => setSelected(new Map())}
              onTagged={tagged}
            />
          )}
        </div>
      )}

      {saving && topic && (
        <SaveTopicDialog
          topicId={topic}
          saved={saved as EditorTopic | undefined}
          draft={{ regex_hint: pattern || null, significance }}
          impact={impact}
          onSaved={() => {
            patch({ pattern: null, significance: undefined })
            // Gained and lost were relative to the regex just replaced.
            setRun(null)
            setSelected(new Map())
            setSaving(false)
          }}
          onReload={() => {
            patch({ pattern: null, significance: undefined })
            setRun(null)
            setSaving(false)
          }}
          onClose={() => setSaving(false)}
        />
      )}
      <ConfirmDialog
        open={!!switching || blocker.state === "blocked"}
        destructive
        title="Discard unsaved changes?"
        description="The regex you typed has not been saved."
        confirmLabel="Discard"
        onConfirm={() => {
          if (switching) switchTopic(switching.topic)
          else blocker.proceed?.()
        }}
        onClose={() => {
          if (switching) setSwitching(null)
          else blocker.reset?.()
        }}
      />
    </div>
  )
}
