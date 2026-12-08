"use client"

import type { ReactNode } from "react"

import type { PlaygroundFilterResult } from "@/lib/design-system"
import { cn } from "@workspace/ui/lib/utils"

export interface ComponentSlotProps {
  /** Exact `packages/ui/src/components/<slug>.tsx` basename. */
  slug: string
  /** Optional nested slugs whose match keeps this ancestor wrapper visible. */
  descendantSlugs?: readonly string[]
  filter: PlaygroundFilterResult
  className?: string
  children: ReactNode
}

/**
 * Marks a rendered vendored component specimen with `data-component="<slug>"`
 * and applies ancestor-safe search filtering: when a nested slug matches the
 * active query, its parent wrapper stays visible while the matching slot is
 * highlighted.
 */
export function ComponentSlot({
  slug,
  descendantSlugs = [],
  filter,
  className,
  children,
}: ComponentSlotProps) {
  const selfMatches = filter.matchedSlugs.has(slug)
  const descendantMatches = descendantSlugs.some((child) =>
    filter.matchedSlugs.has(child)
  )
  const visible = !filter.isFiltering || selfMatches || descendantMatches
  const highlighted = filter.isFiltering && selfMatches

  if (!visible) return null

  return (
    <div
      data-component={slug}
      data-search-match={highlighted ? "true" : undefined}
      className={cn(
        "min-w-0",
        highlighted &&
          "rounded-2xl ring-2 ring-ring ring-offset-2 ring-offset-background",
        className
      )}
    >
      {children}
    </div>
  )
}
