import type { ComponentProps } from "react"

import { cn } from "@workspace/ui/lib/utils"

export type CardSurfaceProps = ComponentProps<"div">

/**
 * Opt-in Local Primitive wrapping Header + Content inside `<Card>` for
 * `nested`, `detached`, and `sleeve` Container Framings. Always `display: flex`
 * (never `display: contents`) so bounding rects and observers stay intact.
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
