import { useEffect, useMemo, useRef, useState } from "preact/hooks"
import { openNotice } from "../../components/notice.tsx"
import { useLiveData } from "../../lib/live.ts"
import {
  autoChat,
  hasNoStreams,
  isStreamCell,
} from "../../lib/multiview/cells.ts"
import { accentHues, resolveChats } from "../../lib/multiview/chat.ts"
import {
  decodeToCells,
  encodeLayout,
  permalinkPath,
} from "../../lib/multiview/codec.ts"
import {
  addChat,
  addEmptyCellAt,
  addStream,
  applyLayout,
  clearCell,
  emptyLayout,
  removeCell,
  setContent,
  setRect,
  swapRects,
  withInitialMute,
} from "../../lib/multiview/layout.ts"
import type {
  Cell,
  CellId,
  ChatTarget,
  DecodedLayout,
  Stream,
} from "../../lib/multiview/types.ts"
import { streamId } from "../../lib/multiview/cells.ts"
import { Dialog } from "./dialog.tsx"
import {
  makeDescribe,
  type CellActions,
  type CellEnv,
  type GestureKind,
} from "./env.ts"
import { CopyIcon } from "./icons.tsx"
import { hub, useHub } from "./players.ts"
import { Picker } from "./picker.tsx"
import { PresetsDialog } from "./presets-dialog.tsx"
import { Stage } from "./stage.tsx"
import { toast, Toaster } from "./toast.tsx"
import { Toolbar } from "./toolbar.tsx"
import "./multiview.css"

const LAYOUT_KEY = "mini.multiview.v1"
const TOOLBAR_KEY = "mini.multiview.toolbar"
const YOUTUBE_ID = /^[\w-]{11}$/

type DialogState =
  | null
  | { kind: "picker"; cellId: CellId | null }
  | { kind: "presets" }
  | { kind: "share"; url: string }

function readStored(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

function writeStored(key: string, value: string) {
  try {
    localStorage.setItem(key, value)
  } catch {
    // Private mode or a full quota: the URL still carries the layout.
  }
}

/** What to show first: the link, else the last session, else an empty layout. */
function bootLayout(layout: string | null): {
  cells: Cell[]
  invalid: boolean
} {
  let invalid = false
  if (layout) {
    const cells = decodeToCells(layout)
    if (cells) return { cells: withInitialMute(cells), invalid }
    invalid = true
  }
  const stored = readStored(LAYOUT_KEY)
  const cells = stored ? decodeToCells(stored) : null
  return { cells: cells ? withInitialMute(cells) : emptyLayout(), invalid }
}

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable ||
    ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))

export function MultiviewPage({ layout }: { layout: string | null }) {
  useHub()
  const { data } = useLiveData()

  const boot = useRef<{
    cells: Cell[]
    invalid: boolean
    add: string[]
  }>(undefined)
  boot.current ??= {
    ...bootLayout(layout),
    add: (new URLSearchParams(location.search).get("add") ?? "")
      .split(",")
      .map((id) => id.trim())
      .filter((id) => YOUTUBE_ID.test(id)),
  }

  const [cells, setCells] = useState(boot.current.cells)
  const cellsRef = useRef(cells)
  const [edit, setEdit] = useState(false)
  const [dialog, setDialog] = useState<DialogState>(null)
  const [reloadKeys, setReloadKeys] = useState<Record<CellId, number>>({})
  const [toolbarOpen, setToolbarOpen] = useState(
    () => readStored(TOOLBAR_KEY) !== "0"
  )
  const [fullscreen, setFullscreen] = useState(!!document.fullscreenElement)
  const gesture = useRef<
    ((kind: GestureKind, id: CellId, event: PointerEvent) => void) | null
  >(null)
  const lastEncoded = useRef<string | null>(null)

  /** Every change goes through here so callbacks never see stale cells. */
  const apply = (change: (cells: Cell[]) => Cell[] | null | undefined) => {
    const next = change(cellsRef.current)
    if (!next) return
    cellsRef.current = next
    setCells(next)
  }

  /** Returns how many could not be placed, after saying so. */
  const addVideos = (streams: Stream[]) => {
    let failed = 0
    for (const stream of streams) {
      apply((current) => {
        const result = addStream(current, stream)
        if (!result.placed) failed++
        return result.cells
      })
    }
    if (failed) toast("No room left, pick a bigger layout")
    return failed
  }

  // Persistence: the URL and localStorage always hold the current layout.
  useEffect(() => {
    const encoded = encodeLayout(cells)
    if (encoded === lastEncoded.current) return
    lastEncoded.current = encoded
    try {
      history.replaceState(
        history.state,
        "",
        `/multiview/${encodeURIComponent(encoded)}`
      )
    } catch {
      // Sandboxed frames may refuse; the layout is still saved below.
    }
    writeStored(LAYOUT_KEY, encoded)
  }, [cells])

  // One-time: report a bad link, then take videos from `?add=`.
  useEffect(() => {
    if (boot.current!.invalid) toast("That layout link isn't valid")
    if (boot.current!.add.length) {
      addVideos(
        boot.current!.add.map((videoId) => ({ type: "video", videoId }))
      )
    }
  }, [])

  // Back and forward change the prop; our own replaceState never does.
  const firstRun = useRef(true)
  useEffect(() => {
    if (firstRun.current) {
      firstRun.current = false
      return
    }
    if (!layout || layout === lastEncoded.current) return
    const next = decodeToCells(layout)
    if (next) apply(() => withInitialMute(next))
    else toast("That layout link isn't valid")
  }, [layout])

  useEffect(() => {
    const previous = document.title
    document.title = "Multiview - Holodex (maintenance)"
    document.documentElement.classList.add("mv-lock")
    return () => {
      document.title = previous
      document.documentElement.classList.remove("mv-lock")
    }
  }, [])

  useEffect(() => {
    const onChange = () => setFullscreen(!!document.fullscreenElement)
    document.addEventListener("fullscreenchange", onChange)
    return () => document.removeEventListener("fullscreenchange", onChange)
  }, [])

  const toggleFullscreen = () => {
    const request = document.fullscreenElement
      ? document.exitFullscreen()
      : document.documentElement.requestFullscreen()
    request.catch(() => toast("Fullscreen isn't available here"))
  }

  const toggleToolbar = () => {
    const next = !toolbarOpen
    setToolbarOpen(next)
    writeStored(TOOLBAR_KEY, next ? "1" : "0")
  }

  const muteAll = (muted: boolean) =>
    hub.ids().forEach((id) => hub.setMuted(id, muted))

  const syncLive = () => {
    const moved = hub.ids().filter((id) => hub.seekLive(id)).length
    toast(
      moved
        ? `Jumped ${moved} live ${moved === 1 ? "stream" : "streams"} to the live edge`
        : "No live streams to sync"
    )
  }

  const share = async () => {
    const url = location.origin + permalinkPath(cellsRef.current)
    try {
      await navigator.clipboard.writeText(url)
      toast("Link copied")
    } catch {
      setDialog({ kind: "share", url })
    }
  }

  const addChatCell = () => {
    const next = addChat(cellsRef.current)
    if (next) apply(() => next)
    else toast("No room left, pick a bigger layout")
  }

  const applyPreset = (preset: DecodedLayout) => {
    const result = applyLayout(cellsRef.current, preset)
    apply(() => result.cells)
    setDialog(null)
    if (result.dropped) {
      toast(
        `${result.dropped} ${result.dropped === 1 ? "item" : "items"} didn't fit and ${
          result.dropped === 1 ? "was" : "were"
        } removed`
      )
    }
  }

  const pick = (stream: Stream) => {
    if (dialog?.kind !== "picker") return
    const { cellId } = dialog
    if (cellId) {
      const current = cellsRef.current
      const old = current.find((cell) => cell.id === cellId)
      const others = hasNoStreams(current.filter((cell) => cell.id !== cellId))
      const muted =
        old && isStreamCell(old) ? (old.content.muted ?? false) : !others
      apply((cells) => setContent(cells, cellId, { ...stream, muted }))
      setDialog(null)
    } else {
      if (!addVideos([stream])) toast(`Added ${describe(stream).name}`)
    }
  }

  const describe = useMemo(() => makeDescribe(data), [data])
  const knownIds = useMemo(
    () => new Set(data?.videos.map((video) => video.id)),
    [data]
  )
  const hues = useMemo(() => accentHues(cells), [cells])
  const chats = useMemo(() => resolveChats(cells), [cells])

  const actions: CellActions = {
    pick: (cellId) => setDialog({ kind: "picker", cellId }),
    addChatTo: (cellId) => apply((c) => setContent(c, cellId, autoChat())),
    clear: (cellId) => apply((c) => clearCell(c, cellId)),
    remove: (cellId) => apply((c) => removeCell(c, cellId)),
    reload: (cellId) => {
      const cell = cellsRef.current.find((c) => c.id === cellId)
      if (cell?.content?.type === "video") hub.reload(cellId)
      else
        setReloadKeys((keys) => ({
          ...keys,
          [cellId]: (keys[cellId] ?? 0) + 1,
        }))
    },
    setChatTarget: (cellId, target: ChatTarget) =>
      apply((c) =>
        c.map((cell) =>
          cell.id === cellId && cell.content?.type === "chat"
            ? { ...cell, content: { type: "chat", target } }
            : cell
        )
      ),
    startGesture: (kind, cellId, event) =>
      gesture.current?.(kind, cellId, event),
    addEmptyAt: (point) => {
      const next = addEmptyCellAt(cellsRef.current, point)
      if (next) apply(() => next)
      else toast("No room for a cell there")
    },
  }

  const env: CellEnv = {
    cells,
    edit,
    hues,
    chats,
    describe,
    knownIds,
    reloadKeys,
    noStreams: hasNoStreams(cells),
    actions,
  }

  // Keyboard shortcuts. Dialogs handle their own Esc before this runs.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (!dialog && edit) setEdit(false)
        return
      }
      if (dialog || event.ctrlKey || event.metaKey || event.altKey) return
      if (isTyping(event.target)) return
      switch (event.key.toLowerCase()) {
        case "a":
          setDialog({ kind: "picker", cellId: null })
          break
        case "e":
          setEdit((value) => !value)
          break
        case "f":
          toggleFullscreen()
          break
        case "m":
          muteAll(!hub.allMuted())
          break
        default:
          return
      }
      event.preventDefault()
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  })

  const inLayout = new Set(
    cells.filter(isStreamCell).map((c) => streamId(c.content))
  )

  return (
    <div class="theme-dark mv-page">
      <Toolbar
        open={toolbarOpen}
        onToggle={toggleToolbar}
        edit={edit}
        fullscreen={fullscreen}
        onPresets={() => setDialog({ kind: "presets" })}
        onAddVideo={() => setDialog({ kind: "picker", cellId: null })}
        onAddChat={addChatCell}
        onEdit={() => setEdit((value) => !value)}
        onPlayAll={() => hub.ids().forEach(hub.play)}
        onPauseAll={() => hub.ids().forEach(hub.pause)}
        onMuteAll={() => muteAll(true)}
        onUnmuteAll={() => muteAll(false)}
        onSyncLive={syncLive}
        onShare={() => void share()}
        onClearAll={() => {
          apply(() => emptyLayout())
          setEdit(false)
          toast("Cleared")
        }}
        onFullscreen={toggleFullscreen}
        onInfo={openNotice}
      />
      <main class="mv-main">
        <Stage
          env={env}
          onMove={(id, rect) => apply((c) => setRect(c, id, rect))}
          onSwap={(a, b) => apply((c) => swapRects(c, a, b))}
          registerGesture={(start) => (gesture.current = start)}
        />
        {edit && (
          <p class="mv-edit-hint">
            Edit layout: drag cells to move, drag a corner to resize,
            double-click empty space to add a cell. Esc to finish.
          </p>
        )}
      </main>
      {dialog?.kind === "picker" && (
        <Picker
          targeted={dialog.cellId !== null}
          inLayout={inLayout}
          onPick={pick}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.kind === "presets" && (
        <PresetsDialog onApply={applyPreset} onClose={() => setDialog(null)} />
      )}
      {dialog?.kind === "share" && (
        <ShareDialog url={dialog.url} onClose={() => setDialog(null)} />
      )}
      <Toaster />
    </div>
  )
}

/** Fallback when the clipboard is refused: the link, ready to select. */
function ShareDialog({ url, onClose }: { url: string; onClose: () => void }) {
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => input.current?.select(), [])
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url)
      toast("Link copied")
    } catch {
      input.current?.select()
      toast("Press Ctrl+C to copy the selected link")
    }
  }
  return (
    <Dialog title="Share this layout" onClose={onClose}>
      <div class="mv-share">
        <p class="mv-hint">
          Anyone who opens this link gets the same videos and layout.
        </p>
        <div class="mv-link">
          <input
            ref={input}
            data-autofocus
            class="mv-input"
            readOnly
            value={url}
            aria-label="Permalink"
            onFocus={(event) => event.currentTarget.select()}
          />
          <button
            type="button"
            class="mv-btn mv-btn-primary"
            onClick={() => void copy()}
          >
            <CopyIcon /> Copy
          </button>
        </div>
      </div>
    </Dialog>
  )
}
