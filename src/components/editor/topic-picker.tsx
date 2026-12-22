import { useState } from "react"
import { cn } from "cn"

import { XIcon } from "@/components/icons"
import { Button, buttonVariants } from "@/components/ui/button"
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
  ComboboxTrigger,
} from "@/components/ui/combobox"
import type { EditorTopic } from "@/lib/editor/types"

const CREATE = "\u0000create:"

/** Picks a topic, or names a new one. Nothing is written until Save. */
export function TopicPicker({
  id,
  topics,
  value,
  onChange,
}: {
  id: string
  topics: EditorTopic[]
  value: string | null
  onChange: (topic: string | null) => void
}) {
  const [query, setQuery] = useState("")
  const typed = query.trim()
  const lower = typed.toLowerCase()
  const byId = new Map(topics.map((topic) => [topic.id, topic]))
  const items = [...topics]
    .sort((a, b) => b.count - a.count)
    .map((topic) => topic.id)
    .filter((topic) => topic.toLowerCase().includes(lower))
  if (typed && !topics.some((topic) => topic.id.toLowerCase() === lower))
    items.push(CREATE + typed)

  return (
    <div className="flex items-center gap-1">
      <Combobox
        items={items}
        filter={null}
        value={value}
        inputValue={query}
        onInputValueChange={setQuery}
        onValueChange={(next: string | null) => {
          if (next) onChange(next.replace(CREATE, ""))
        }}
        onOpenChange={(open) => {
          if (!open) setQuery("")
        }}
        autoHighlight
      >
        <ComboboxTrigger
          id={id}
          className={cn(
            buttonVariants({ variant: "outline" }),
            "w-56 justify-between"
          )}
        >
          <span className={cn("truncate", !value && "text-muted-foreground")}>
            {value ?? "No topic (test only)"}
          </span>
        </ComboboxTrigger>
        <ComboboxContent className="min-w-72">
          <ComboboxInput
            showTrigger={false}
            placeholder="Search or name a topic"
          />
          <ComboboxEmpty>No topics</ComboboxEmpty>
          <ComboboxList>
            {(item: string) => {
              const topic = byId.get(item)
              return (
                <ComboboxItem key={item} value={item}>
                  {item.startsWith(CREATE) ? (
                    <span>Create topic "{item.slice(CREATE.length)}"</span>
                  ) : (
                    <>
                      <span className="flex-1 truncate">{item}</span>
                      <span className="text-xs text-muted-foreground tabular-nums">
                        {topic?.regex_hint ? "regex · " : ""}
                        {topic?.count.toLocaleString()}
                      </span>
                    </>
                  )}
                </ComboboxItem>
              )
            }}
          </ComboboxList>
        </ComboboxContent>
      </Combobox>
      {value && (
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Clear topic"
          title="Clear topic"
          onClick={() => onChange(null)}
        >
          <XIcon />
        </Button>
      )}
    </div>
  )
}
