import { applyEdit, type PlaylistContent, type PlaylistEdit } from "./edits.ts"

export type PlaylistSaveStatus = "saving" | "failed"

interface PlaylistWriterOptions {
  load: (id: number) => Promise<PlaylistContent>
  /** Replaces the whole playlist. */
  save: (id: number, content: PlaylistContent) => Promise<unknown>
  /** Adds one video to the end. May reject when it is already there. */
  append: (id: number, videoId: string) => Promise<unknown>
  /** Undefined once everything is saved or given up on. */
  onStatus: (id: number, status: PlaylistSaveStatus | undefined) => void
  onSaved: (id: number) => void
  /** Milliseconds to wait for more edits before saving. */
  delay?: number
}

interface PendingEdit {
  edit: PlaylistEdit
  settle: (changedIds: string[] | null) => void
}

interface Queue {
  pending: PendingEdit[]
  running: boolean
  timer?: ReturnType<typeof setTimeout>
  /**
   * What an unconfirmed save started from. The server may have stored only part
   * of that save, so a retry builds on this instead of reading the list back.
   */
  base?: PlaylistContent
}

const ids = (content: PlaylistContent) => content.videos.map((v) => v.id)

const isSame = (a: PlaylistContent, b: PlaylistContent) =>
  a.name === b.name && ids(a).join() === ids(b).join()

/** Ids present in one list but not in the other. */
function difference(a: PlaylistContent, b: PlaylistContent): string[] {
  const [before, after] = [new Set(ids(a)), new Set(ids(b))]
  return [
    ...ids(a).filter((id) => !after.has(id)),
    ...ids(b).filter((id) => !before.has(id)),
  ]
}

/**
 * Saves edits one playlist at a time and in order. The API can only replace a
 * whole playlist, so edits are replayed on a fresh copy right before saving:
 * a page left open for hours then cannot undo what another device added.
 */
export function createPlaylistWriter(options: PlaylistWriterOptions) {
  const { load, save, append, onStatus, onSaved, delay = 300 } = options
  const queues = new Map<number, Queue>()

  async function write(id: number, queue: Queue, edits: PlaylistEdit[]) {
    const [first] = edits
    if (
      !queue.base &&
      edits.length === 1 &&
      first.type === "add" &&
      first.videos.length === 1
    ) {
      try {
        await append(id, first.videos[0].id)
        return [[first.videos[0].id]]
      } catch {
        // Already in the playlist, or a failure that saving in full runs into.
      }
    }

    const retrying = !!queue.base
    const before = queue.base ?? (await load(id))
    let after = before
    const changed = edits.map((edit) => {
      const next = applyEdit(after, edit)
      const changedIds = difference(after, next)
      after = next
      return changedIds
    })
    if (retrying || !isSame(before, after)) {
      queue.base = before
      await save(id, after)
      queue.base = undefined
    }
    return changed
  }

  async function flush(id: number, queue: Queue) {
    if (queue.running) return
    queue.running = true
    const abandoned = () => queues.get(id) !== queue
    try {
      while (queue.pending.length) {
        const batch = [...queue.pending]
        const changed = await write(
          id,
          queue,
          batch.map(({ edit }) => edit)
        )
        if (abandoned()) return
        queue.pending.splice(0, batch.length)
        batch.forEach(({ settle }, index) => settle(changed[index]))
      }
      queues.delete(id)
      onStatus(id, undefined)
      onSaved(id)
    } catch {
      queue.running = false
      if (!abandoned()) onStatus(id, "failed")
    }
  }

  function schedule(id: number, queue: Queue) {
    onStatus(id, "saving")
    clearTimeout(queue.timer)
    queue.timer = setTimeout(() => void flush(id, queue), delay)
  }

  function discard(id: number) {
    const queue = queues.get(id)
    if (!queue) return
    clearTimeout(queue.timer)
    queues.delete(id)
    onStatus(id, undefined)
    for (const { settle } of queue.pending) settle(null)
  }

  return {
    /**
     * Resolves once saved, with the ids it added or removed, or with null if
     * the edit was discarded. A failure keeps the edit, to retry or discard.
     */
    edit(id: number, edit: PlaylistEdit): Promise<string[] | null> {
      const queue = queues.get(id) ?? { pending: [], running: false }
      queues.set(id, queue)
      return new Promise((settle) => {
        queue.pending.push({ edit, settle })
        schedule(id, queue)
      })
    },
    retry(id: number) {
      const queue = queues.get(id)
      if (queue) schedule(id, queue)
    },
    discard,
    discardAll: () => [...queues.keys()].forEach(discard),
    pending: (id: number): PlaylistEdit[] =>
      queues.get(id)?.pending.map(({ edit }) => edit) ?? [],
  }
}
