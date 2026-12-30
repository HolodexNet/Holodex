export interface SessionParams {
  main: string
  collabs: string[]
  lang: string | null
}

/** `?video=<main>&collab=<a>&collab=<b>&lang=en`; `video` matches the old UI. */
export function readSessionParams(search: URLSearchParams): SessionParams {
  const main = search.get("video")?.trim() ?? ""
  const collabs = unique(
    search
      .getAll("collab")
      .map((value) => value.trim())
      .filter((value) => value && value !== main)
  )
  return { main, collabs, lang: search.get("lang") || null }
}

export function writeSessionParams(params: SessionParams): URLSearchParams {
  const search = new URLSearchParams()
  if (params.main.trim()) search.set("video", params.main.trim())
  for (const collab of unique(params.collabs.map((c) => c.trim()))) {
    if (collab && collab !== params.main.trim()) search.append("collab", collab)
  }
  if (params.lang) search.set("lang", params.lang)
  return search
}

function unique(values: string[]): string[] {
  return [...new Set(values)]
}
