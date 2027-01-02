/**
 * Every server call the toolbox makes, so that a demoted editor is noticed on
 * the first 403.
 */
import { api, ApiError } from "@/lib/api"
import { useAuth } from "@/stores/auth"

async function call<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run()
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

export const editorApi: typeof api.editor & {
  setTopics: typeof api.curation.setTopics
} = {
  topics: (...args) => call(() => api.editor.topics(...args)),
  saveTopic: (...args) => call(() => api.editor.saveTopic(...args)),
  testRegex: (...args) => call(() => api.editor.testRegex(...args)),
  refreshVideos: (...args) => call(() => api.editor.refreshVideos(...args)),
  recrawlChannels: (...args) => call(() => api.editor.recrawlChannels(...args)),
  videoTopics: (...args) => call(() => api.editor.videoTopics(...args)),
  unsetVideoTopics: (...args) =>
    call(() => api.editor.unsetVideoTopics(...args)),
  setTopics: (...args) => call(() => api.curation.setTopics(...args)),
  channels: (...args) => call(() => api.editor.channels(...args)),
  channel: (...args) => call(() => api.editor.channel(...args)),
  updateChannel: (...args) => call(() => api.editor.updateChannel(...args)),
  orgs: (...args) => call(() => api.editor.orgs(...args)),
  suborgs: (...args) => call(() => api.editor.suborgs(...args)),
  externals: (...args) => call(() => api.editor.externals(...args)),
  bindExternal: (...args) => call(() => api.editor.bindExternal(...args)),
  updateExternal: (...args) => call(() => api.editor.updateExternal(...args)),
  unbindExternal: (...args) => call(() => api.editor.unbindExternal(...args)),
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
