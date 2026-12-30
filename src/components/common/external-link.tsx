import type { ComponentProps } from "react"

export const LINKS = {
  discord: "https://discord.gg/jctkgHBt4b",
  twitter: "https://twitter.com/holodex",
  twitterDm:
    "https://twitter.com/messages/compose?recipient_id=1320894663084048384",
  github: "https://github.com/HolodexNet/Holodex",
  issues: "https://github.com/HolodexNet/Holodex/issues",
  apiDocs: "https://docs.holodex.net/",
  kofi: "https://ko-fi.com/holodex",
  crowdin: "https://crwd.in/holodex",
  changelog: "https://github.com/HolodexNet/Holodex/blob/dev/docs/CHANGELOG.md",
} as const

export function ExternalLink({
  href,
  className,
  ...props
}: ComponentProps<"a"> & { href: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={className}
      {...props}
    />
  )
}

/** Inline link styling for running text. */
export const textLink =
  "font-medium text-complement underline decoration-complement/40 underline-offset-2 hover:decoration-complement"
