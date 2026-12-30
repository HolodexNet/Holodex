import assert from "node:assert/strict"
import test from "node:test"

import { findUsage, pickMessages } from "../scripts/messages-core.ts"

const messages = {
  nav: { home: "Home", old: "Unused" },
  shared: "Shared",
  about: { title: "About", team: "Team" },
  report: { reasons: ["Spam", "Other"] },
}

function usage(files) {
  return findUsage({
    entry: "/src/main.tsx",
    src: "/src",
    messages,
    read: (path) => files[path] ?? null,
  })
}

const app = {
  "/src/main.tsx": `
    import type { Team } from "./team"
    import { Nav } from "@/nav"
    const About = lazy(() => import("@/pages/about"))
    const Plain = lazy(() => import("@/pages/plain"))
  `,
  "/src/nav/index.ts": `export { Nav } from "./nav"`,
  "/src/nav/nav.tsx": `export const Nav = () => <a title={t("shared")}>{t("nav.home")}</a>`,
  "/src/pages/about.tsx": `
    import { Team } from "../team.tsx"
    export default () => t(open ? "about.title" : "shared")
  `,
  "/src/pages/plain.tsx": `export default () => t("shared")`,
  "/src/team.tsx": `
    export const LABELS = { team: "about.team" }
    export const reason = { labelKey: "report.reasons.1" }
  `,
}

test("splits messages by whether the main chunk or only lazy code uses them", () => {
  const { core, rest, needsRest } = usage(app)
  assert.deepEqual([...core], ["nav.home", "shared"])
  // A type import does not load team.tsx; the lazy page does.
  assert.deepEqual([...rest], ["about.title", "about.team", "report.reasons"])
  assert.equal(needsRest("/src/pages/about.tsx"), true)
  assert.equal(needsRest("/src/pages/plain.tsx"), false)
})

test("refuses keys put together at runtime", () => {
  for (const key of ["`about.${id}`", '"about." + id', "`nav.ho${id}`"])
    assert.throws(
      () => usage({ "/src/main.tsx": `t(${key})` }),
      /main\.tsx: a translation key is put together/
    )
  usage({ "/src/main.tsx": "open(`/about.${id}`); size(`${id}.about`)" })
})

test("fills in untranslated messages from English", () => {
  const translated = {
    nav: { home: "ホーム", old: "未使用" },
    about: { team: null },
  }
  assert.deepEqual(
    pickMessages(
      ["nav.home", "about.team", "report.reasons"],
      [translated, messages]
    ),
    {
      nav: { home: "ホーム" },
      about: { team: "Team" },
      report: { reasons: ["Spam", "Other"] },
    }
  )
})
