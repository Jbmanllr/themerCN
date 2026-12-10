import type { ComponentProps, CSSProperties, ReactNode } from "react"

import { cn } from "@workspace/ui/lib/utils"

import type { MarkFinish } from "./section"

export type GridRules = "none" | "rows" | "cols" | "rows cols"
export type GridEdges = "none" | "all" | "rounded" | "flush"
export type GridMarks = MarkFinish

type GridFrameMode = "all" | "inner" | "rounded" | "flush"

export interface GridProps extends ComponentProps<"div"> {
  /** Fixed column track count; sets `--cols` for safe cell span clamping. */
  columns?: number
  /** Minimum track width for responsive `auto-fit` grids; sets `data-min=""` and `--cell-min`. */
  min?: string
  /** Interior cell partition rules (`"none"`, `"rows"`, `"cols"`, or `"rows cols"`). */
  rules?: GridRules
  /** Outer perimeter framing (`"none"`, `"all"`, `"rounded"`, or `"flush"`). */
  edges?: GridEdges
  /**
   * Optional corner/intersection mark finish (`"none"`, `"extend"`,
   * `"crosshair"`, `"brackets"`, `"crop"`, or `"dots"`).
   */
  marks?: GridMarks
  /**
   * Optional client overlay slot (e.g. `<GridVertices />`) mounted inside
   * `[data-grid-frame]` beside `[data-grid]` / `[data-grid-clip]`.
   */
  markOverlay?: ReactNode
  /**
   * Optional classes applied to the outer `[data-grid-frame]` wrapper when
   * clipping, corner marks, or `markOverlay` are active.
   */
  frameClassName?: string
}

/**
 * Pure Server Component local grid primitive (`data-grid`, ADR 0004 Namespace 4)
 * supporting orthogonal interior `rules`, outer `edges`, CSS 4-corner `marks`,
 * and an opt-in `markOverlay` slot with zero client JavaScript by default.
 */
export function Grid({
  columns,
  min,
  rules = "none",
  edges = "none",
  marks = "none",
  markOverlay,
  frameClassName,
  className,
  style,
  children,
  ...props
}: GridProps) {
  const activeMarks = marks !== "none" ? marks : undefined
  const activeRules = rules !== "none" ? rules : undefined
  const activeEdges = edges !== "none" ? edges : undefined
  const isPartitioned = activeRules !== undefined || activeEdges !== undefined
  const needsClip =
    isPartitioned &&
    (edges === "none" || edges === "rounded" || edges === "flush")
  const needsFrame =
    needsClip || activeMarks !== undefined || markOverlay !== undefined
  const frameMode: GridFrameMode =
    edges === "rounded"
      ? "rounded"
      : edges === "flush"
        ? "flush"
        : edges === "none" && isPartitioned
          ? "inner"
          : "all"

  const hasCustomCols = style !== undefined && "--cols" in style
  const hasCustomCellMin = style !== undefined && "--cell-min" in style
  const effectiveCols = !hasCustomCols ? columns : undefined
  const effectiveCellMin = !hasCustomCellMin ? min : undefined
  const hasGridVars =
    effectiveCols !== undefined || effectiveCellMin !== undefined
  const gridVarStyle = hasGridVars
    ? ({
        "--cols": effectiveCols,
        "--cell-min": effectiveCellMin,
      } as CSSProperties)
    : undefined
  const mergedGridStyle =
    columns !== undefined || min !== undefined
      ? ({
          "--cols": columns,
          "--cell-min": min,
          ...style,
        } as CSSProperties)
      : style

  const grid = (
    <div
      key="grid"
      data-grid=""
      data-min={min !== undefined ? "" : undefined}
      data-rules={activeRules}
      data-edges={activeEdges}
      className={cn("grid", className)}
      style={needsFrame ? gridVarStyle : mergedGridStyle}
      {...props}
    >
      {children}
    </div>
  )

  if (!needsFrame) {
    return grid
  }

  return (
    <div
      data-grid-frame={frameMode}
      data-marks={activeMarks}
      className={frameClassName}
      style={style}
    >
      {needsClip ? (
        <div key="clip" data-grid-clip="">
          {grid}
        </div>
      ) : (
        grid
      )}
      {markOverlay}
    </div>
  )
}

export interface CellProps extends ComponentProps<"div"> {
  /** Column span (`--span`), clamped safely to `--cols` inside fixed-column `[data-grid]`. */
  span?: number
  /** Row span (`--row-span`). */
  rowSpan?: number
  /** Apply default cell padding (`--cell-pad`); defaults to `true`. */
  padded?: boolean
}

/** Local grid cell primitive (`data-cell`, ADR 0004 Namespace 4). */
export function Cell({
  span,
  rowSpan,
  padded = true,
  className,
  style,
  ...props
}: CellProps) {
  const hasCellVars = span !== undefined || rowSpan !== undefined
  const cellStyle = hasCellVars
    ? ({
        "--span": span,
        "--row-span": rowSpan,
        ...style,
      } as CSSProperties)
    : style

  return (
    <div
      data-cell=""
      data-cell-padded={padded ? "" : undefined}
      className={cn("min-w-0", className)}
      style={cellStyle}
      {...props}
    />
  )
}
