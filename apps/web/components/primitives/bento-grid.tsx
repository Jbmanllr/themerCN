import type { ComponentProps } from "react"

import { cn } from "@workspace/ui/lib/utils"

export type BentoGridVariant = "gapped" | "seamless"
export type BentoGridMarks =
  "none" | "extend" | "crosshair" | "brackets" | "crop" | "dots"

export interface BentoGridProps extends ComponentProps<"div"> {
  /** Shared single-seam (`seamless`) or spaced (`gapped`) layout. */
  variant?: BentoGridVariant
  /**
   * Corner finish at the four outer vertices (`seamless` only): `"none"`,
   * `"extend"`, `"crosshair"`, `"brackets"`, `"crop"`, or `"dots"`.
   * Inherits scoped border width and color tokens (`--mark-width`,
   * `--mark-color`, `--mark-size`, `--mark-offset`).
   */
  marks?: BentoGridMarks
  /**
   * Strip outer border & outer border-radius (`seamless` only) so the grid
   * sits flush inside `<SectionContent frame="flush">` with zero double borders.
   */
  flush?: boolean
  /**
   * Optional classes applied to the outer `[data-grid-frame="rounded"]` wrapper
   * rendered for standalone rounded seamless grids (`mt-*`, `col-span-*`, etc.).
   */
  frameClassName?: string
}

const MARK_POSITIONS = ["tl", "tr", "bl", "br"] as const

/**
 * Opt-in Local Primitive for shared-border grids (`data-grid`) and optional
 * corner finishes (`data-grid-marks`). Never applied to `<html>`.
 */
export function BentoGrid({
  variant = "gapped",
  marks = "none",
  flush = false,
  frameClassName,
  className,
  style,
  children,
  ...props
}: BentoGridProps) {
  const activeMarks =
    variant === "seamless" && marks !== "none" ? marks : undefined
  const isFlush = variant === "seamless" && flush
  const isStandaloneRounded =
    variant === "seamless" && activeMarks === undefined && !isFlush

  const grid = (
    <div
      data-grid={variant}
      data-grid-marks={activeMarks}
      data-grid-flush={isFlush ? "true" : undefined}
      className={cn("grid", className)}
      style={isStandaloneRounded ? undefined : style}
      {...props}
    >
      {children}
      {activeMarks !== undefined &&
        MARK_POSITIONS.map((pos) => (
          <span
            key={pos}
            aria-hidden="true"
            data-grid-mark={pos}
            className="pointer-events-none absolute z-10"
          />
        ))}
    </div>
  )

  if (isStandaloneRounded) {
    return (
      <div data-grid-frame="rounded" className={frameClassName} style={style}>
        {grid}
      </div>
    )
  }

  return grid
}
