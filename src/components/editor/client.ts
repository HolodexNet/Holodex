/**
 * Every server call the toolbox makes. It adds the two things they share: a
 * demoted editor is noticed on the first 403, and `?mock=1` swaps in fixtures
 * while developing.
 */
import { api, ApiError } from "@/lib/api"
import { useAuth } from "@/stores/auth"

type EditorApi = typeof api.editor & {
  setTopics: typeof api.curation.setTopics
}

/** Read once: the flag has to survive moving between tools. */
export const mocked =
  import.meta.env.DEV &&
  new URLSearchParams(window.location.search).get("mock") === "1"

async function backend(): Promise<EditorApi> {
  // The DEV check is inline so the production build drops the fixtures.
  if (import.meta.env.DEV && mocked) return (await import("./mocks")).mockApi
  return { ...api.editor, setTopics: api.curation.setTopics }
}

async function call<T>(run: (editor: EditorApi) => Promise<T>): Promise<T> {
  try {
    return await run(await backend())
  } catch (error) {
    if (error instanceof ApiError && error.status === 403) {
      // The new role makes the route guard react by itself.
      await api
        .refreshSession(AbortSignal.timeout(10_000))
        .then((session) => useAuth.getState().setSession(session))
        .catch(() => {})
    }
    throw error
  }
}

export const editorApi: EditorApi = {
  topics: (...args) => call((editor) => editor.topics(...args)),
  saveTopic: (...args) => call((editor) => editor.saveTopic(...args)),
  testRegex: (...args) => call((editor) => editor.testRegex(...args)),
  refreshVideos: (...args) => call((editor) => editor.refreshVideos(...args)),
  recrawlChannels: (...args) =>
    call((editor) => editor.recrawlChannels(...args)),
  setTopics: (...args) => call((editor) => editor.setTopics(...args)),
}

export function errorMessage(error: unknown): string {
  if (!(error instanceof ApiError))
    return "Couldn't reach the server. Check your connection and try again."
  const explained =
    !!error.body && typeof error.body === "object" && "message" in error.body
  if (error.status === 404 && !explained)
    return "This tool's server support isn't deployed yet."
  if (error.status === 429)
    return "Too many requests. Wait a moment, then try again."
  return error.message || `The request failed (${error.status}).`
}
