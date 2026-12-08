import type { ComponentProps } from "react"

import { cn } from "@workspace/ui/lib/utils"

export type BentoGridVariant = "gapped" | "seamless"

export interface BentoGridProps extends ComponentProps<"div"> {
  /** Shared 1-hairline (`seamless`) or spaced (`gapped`) layout. */
  variant?: BentoGridVariant
  /** Render out-of-flow Swiss `+` registration marks at the four outer corners (`seamless` only). */
  marks?: boolean
}

const MARK_POSITIONS = ["tl", "tr", "bl", "br"] as const

/**
 * Opt-in Local Primitive for shared-hairline grids (`data-grid`) and optional
 * corner registration marks (`data-grid-marks`). Never applied to `<html>`.
 */
export function BentoGrid({
  variant = "gapped",
  marks = false,
  className,
  children,
  ...props
}: BentoGridProps) {
  const showMarks = variant === "seamless" && marks
  return (
    <div
      data-grid={variant}
      data-grid-marks={showMarks ? "true" : undefined}
      className={cn("grid", className)}
      {...props}
    >
      {children}
      {showMarks &&
        MARK_POSITIONS.map((pos) => (
          <span
            key={pos}
            aria-hidden="true"
            data-grid-mark={pos}
            className="pointer-events-none absolute z-10 size-2.5"
          />
        ))}
    </div>
  )
}
