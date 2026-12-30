/** Finds which translations the code uses, for the plugin in vite-messages.ts. */
import { posix } from "node:path"
import { parseSync } from "vite"

export type Messages = { [key: string]: Messages | string | string[] }

interface Module {
  keys: string[]
  /** Modules that load along with this one. */
  imports: string[]
  /** Modules it loads later, with `import()`. */
  lazy: string[]
}

export interface Usage {
  /** Keys used by code in the main chunk. */
  core: ReadonlySet<string>
  /** Keys that only lazily loaded code uses. */
  rest: ReadonlySet<string>
  /** Whether loading a module lazily brings in code that uses `rest`. */
  needsRest: (path: string) => boolean
}

/** Dotted paths of every message; a list counts as one. */
export function messageKeys(messages: Messages, prefix = ""): string[] {
  return Object.entries(messages).flatMap(([name, value]) =>
    typeof value === "object" && value !== null && !Array.isArray(value)
      ? messageKeys(value, `${prefix}${name}.`)
      : [prefix + name]
  )
}

function lookup(messages: Messages, key: string) {
  let node: Messages[string] | null | undefined = messages
  for (const name of key.split("."))
    node = (node as Messages | null | undefined)?.[name]
  return node
}

/** The messages for `keys`, each from the first source that has it. */
export function pickMessages(
  keys: Iterable<string>,
  sources: readonly Messages[]
): Messages {
  const picked: Messages = {}
  for (const key of keys) {
    const value = sources
      .map((source) => lookup(source, key))
      .find((message) => message !== undefined && message !== null)
    if (value === undefined) continue
    const path = key.split(".")
    let node = picked
    for (const name of path.slice(0, -1)) node = (node[name] ??= {}) as Messages
    node[path.at(-1)!] = value!
  }
  return picked
}

/** `import()` calls with a fixed address, as offsets into the code. */
export function lazyImports(path: string, code: string) {
  return parseSync(path, code).module.dynamicImports.flatMap((found) => {
    const { start, end } = found.moduleRequest
    const literal = /^(["'`])([^$]*)\1$/.exec(code.slice(start, end).trim())
    return literal
      ? [{ start: found.start, end: found.end, specifier: literal[2] }]
      : []
  })
}

/** The source file an import refers to, or null for packages and assets. */
export function resolveImport(
  specifier: string,
  from: string,
  src: string,
  read: (path: string) => string | null
): string | null {
  const base = specifier.startsWith("@/")
    ? posix.join(src, specifier.slice(2))
    : specifier.startsWith(".")
      ? posix.join(posix.dirname(from), specifier)
      : null
  if (!base) return null
  return (
    ["", ".ts", ".tsx", "/index.ts", "/index.tsx"]
      .map((ending) => base + ending)
      .find((path) => /\.tsx?$/.test(path) && read(path) !== null) ?? null
  )
}

/**
 * Follows the imports from `entry` and collects each string that is a message
 * key. A key put together at runtime would be missed and its text dropped from
 * the build, so that is an error.
 */
export function findUsage({
  entry,
  src,
  messages,
  read,
}: {
  entry: string
  src: string
  messages: Messages
  /** Contents of a file by its absolute path with forward slashes. */
  read: (path: string) => string | null
}): Usage {
  const allKeys = messageKeys(messages)
  const known = new Set(allKeys)

  const scan = (path: string): Module => {
    const code = read(path)!
    const { program, module, errors } = parseSync(path, code)
    if (errors.length) throw new Error(`${path}: ${errors[0].message}`)

    const keys = new Set<string>()
    const collect = (text: string) => {
      // Some lists are read an item at a time, as `list.0`.
      const key = known.has(text) ? text : text.replace(/\.\d+$/, "")
      if (known.has(key)) keys.add(key)
    }
    const rejectStartOf = (text: string) => {
      if (text.includes(".") && allKeys.some((key) => key.startsWith(text)))
        throw new Error(
          `${path}: a translation key is put together from "${text}…". ` +
            `Write out each key, for example in a switch, so that the build ` +
            `can tell which translations are used.`
        )
    }
    const visit = (value: unknown) => {
      if (Array.isArray(value)) return value.forEach(visit)
      if (value === null || typeof value !== "object") return
      const node = value as {
        type?: string
        value?: unknown
        operator?: string
        left?: { type: string; value?: unknown }
        quasis?: { value: { cooked: string | null } }[]
      }
      if (node.type === "Literal" && typeof node.value === "string")
        collect(node.value)
      else if (node.type === "TemplateLiteral") {
        const [first, ...others] = node.quasis!
        if (others.length) rejectStartOf(first.value.cooked ?? "")
        else collect(first.value.cooked ?? "")
      } else if (
        node.type === "BinaryExpression" &&
        node.operator === "+" &&
        typeof node.left?.value === "string"
      )
        rejectStartOf(node.left.value)
      Object.values(node).forEach(visit)
    }
    visit(program.body)

    const files = (specifiers: string[]) =>
      specifiers.flatMap(
        (specifier) => resolveImport(specifier, path, src, read) ?? []
      )
    return {
      keys: [...keys],
      imports: files([
        ...module.staticImports
          .filter(
            ({ entries }) =>
              !entries.length || entries.some((entry) => !entry.isType)
          )
          .map((found) => found.moduleRequest.value),
        ...module.staticExports.flatMap(({ entries }) =>
          entries.flatMap((entry) =>
            entry.moduleRequest && !entry.isType
              ? [entry.moduleRequest.value]
              : []
          )
        ),
      ]),
      lazy: files(lazyImports(path, code).map((found) => found.specifier)),
    }
  }

  const modules = new Map<string, Module>()
  const moduleAt = (path: string) => {
    let module = modules.get(path)
    if (!module) modules.set(path, (module = scan(path)))
    return module
  }
  const reach = (start: string, next: (module: Module) => string[]) => {
    const seen = new Set([start])
    for (const path of seen)
      for (const found of next(moduleAt(path))) seen.add(found)
    return seen
  }
  const keysOf = (paths: Iterable<string>) =>
    new Set([...paths].flatMap((path) => moduleAt(path).keys))

  const eager = keysOf(reach(entry, (module) => module.imports))
  const all = keysOf(
    reach(entry, (module) => [...module.imports, ...module.lazy])
  )
  // In the order of the file, so that the output is always the same.
  const core = new Set(allKeys.filter((key) => eager.has(key)))
  const rest = new Set(allKeys.filter((key) => all.has(key) && !eager.has(key)))
  return {
    core,
    rest,
    needsRest: (path) =>
      [...keysOf(reach(path, (module) => module.imports))].some((key) =>
        rest.has(key)
      ),
  }
}
