/** One filter of a search, shown as a chip in the search bar. */
export interface Token<C extends string = string> {
  category: C
  value: string
}

/** How the filters of one kind of search are named and combined. */
export interface TokenRules<C extends string> {
  categories: readonly C[]
  /** Prefixes that work in every language, next to the translated names. */
  aliases: readonly (readonly [string, C])[]
  /** Categories whose value is whatever the viewer types. */
  text: ReadonlySet<C>
  /** Adds a filter, replacing or dropping the ones it can't sit next to. */
  add: (tokens: Token<C>[], token: Token<C>) => Token<C>[]
  remove: (tokens: Token<C>[], token: Token<C>) => Token<C>[]
}

type Names<C extends string> = Record<C, string>

const prefixes = <C extends string>(rules: TokenRules<C>, names: Names<C>) => [
  ...rules.categories.map(
    (category) => [names[category].toLowerCase(), category] as const
  ),
  ...rules.aliases,
]

/** Splits `org: holo` into its category and value. */
export function readInput<C extends string>(
  text: string,
  rules: TokenRules<C>,
  names: Names<C>
): { category: C | null; value: string } {
  const match = /^([^:：]+)[:：](.*)$/s.exec(text)
  if (match) {
    const prefix = match[1].trim().toLowerCase()
    const found = prefixes(rules, names).find(([name]) => name === prefix)
    if (found) return { category: found[1], value: match[2].trim() }
  }
  return { category: null, value: text.trim() }
}

/** Categories whose name starts with what was typed. */
export function matchCategories<C extends string>(
  typed: string,
  rules: TokenRules<C>,
  names: Names<C>
): C[] {
  const lower = typed.toLowerCase()
  const found = new Set(
    prefixes(rules, names)
      .filter(([name]) => name.startsWith(lower))
      .map(([, category]) => category)
  )
  return rules.categories.filter((category) => found.has(category))
}

export const tokenKey = (token: Token) => `${token.category}:${token.value}`

/** What is left once `token` has replaced its own kind and any empty range. */
export function withoutReplaced<C extends string>(
  tokens: Token<C>[],
  { category, value }: Token<C>,
  repeatable: ReadonlySet<C>
): Token<C>[] {
  return tokens.filter((x) => {
    if (x.category === category)
      return repeatable.has(category) && x.value !== value
    if (category === "from" && x.category === "to") return x.value >= value
    if (category === "to" && x.category === "from") return x.value <= value
    return true
  })
}
