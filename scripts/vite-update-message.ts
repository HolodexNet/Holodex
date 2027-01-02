import { appendFileSync } from "node:fs"
import { resolve } from "node:path"
import type { Plugin } from "vite"

/** Puts the message into sw.js, where pages of older builds can ask for it. */
export function embedUpdateMessage(message: { en: string }): Plugin {
  let worker: string
  return {
    name: "holodex-update-message",
    apply: "build",
    configResolved({ root, build }) {
      worker = resolve(root, build.outDir, "sw.js")
    },
    closeBundle: {
      sequential: true,
      // VitePWA writes sw.js in this same hook.
      order: "post",
      handler(error) {
        if (error) return
        appendFileSync(
          worker,
          `\nself.addEventListener("message",e=>{e.data?.type==="UPDATE_MESSAGE"&&e.ports[0].postMessage(${JSON.stringify(message)})});\n`
        )
      },
    },
  }
}
