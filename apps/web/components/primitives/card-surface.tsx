import type { ComponentProps } from "react"

import { cn } from "@workspace/ui/lib/utils"

export type CardSurfaceProps = ComponentProps<"div">

/**
 * Opt-in Local Primitive wrapping contiguous `integrated` slots inside `<Card>`
 * for `nested`, `detached`, `sleeve`, and asymmetric Container Framings (zero
 * `clip-path` hacks). Always `display: flex; flex-direction: column` (never
 * `display: contents`, never `container-type: inline-size`) and visually
 * transparent under `unified`, `open`, and `immersive`.
 */
export function CardSurface({ className, ...props }: CardSurfaceProps) {
  return (
    <div
      data-slot="card-surface"
      className={cn(
        "group/card-surface flex flex-col gap-(--card-spacing) has-[>img:first-child]:pt-0",
        className
      )}
      {...props}
    />
  )
}
