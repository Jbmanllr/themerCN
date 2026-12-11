import type { ComponentProps, CSSProperties, ReactNode } from "react"

import { cn } from "@workspace/ui/lib/utils"

import type { MarkFinish } from "./section"

export type GridRules = "none" | "rows" | "cols" | "rows cols"
export type GridEdges = "none" | "inline" | "all" | "rounded"
export type GridMarks = MarkFinish

type GridFrameMode = "all" | "inner" | "inline" | "rounded"

export interface GridProps extends ComponentProps<"div"> {
  /** Fixed column track count; sets `--_cols` fallback so responsive Tailwind `[--cols:N]` classes can override per breakpoint. */
  columns?: number
  /** Minimum track width for responsive `auto-fit` grids; sets `data-min=""` and `--cell-min`. */
  min?: string
  /** Interior cell partition rules (`"none"`, `"rows"`, `"cols"`, or `"rows cols"`). */
  rules?: GridRules
  /** Outer perimeter framing (`"none"`, `"inline"`, `"all"`, or `"rounded"`). `"inline"` draws left/right vertical rails only (pair with `<Section ruled>` for full-width seams); adjacent `"all"` and `"inline"` grids stack with 1px seams. */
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
 * Pure Server Component local 2D grid primitive (`data-grid`, ADR 0004
 * Namespace 4) supporting orthogonal interior `rules`, outer `edges`,
 * Geist-style vertical stacking, pure-CSS 4-corner `marks`, and an opt-in
 * `markOverlay` slot with zero client JavaScript by default.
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
  const needsClip = isPartitioned && edges !== "all"
  const needsFrame =
    needsClip || activeMarks !== undefined || markOverlay !== undefined
  const frameMode: GridFrameMode =
    edges === "none" ? (isPartitioned ? "inner" : "all") : edges

  const customCols =
    style !== undefined && "--cols" in style
      ? (style as Record<string, string | number | undefined>)["--cols"]
      : undefined
  const customCellMin =
    style !== undefined && "--cell-min" in style
      ? (style as Record<string, string | number | undefined>)["--cell-min"]
      : undefined
  const resolvedCols = customCols !== undefined ? customCols : undefined
  const fallbackCols = customCols === undefined ? columns : undefined
  const resolvedCellMin = customCellMin ?? min
  const hasGridVars =
    resolvedCols !== undefined ||
    fallbackCols !== undefined ||
    resolvedCellMin !== undefined

  // Because `[data-grid]` resets `--cols` and `--cell-min` to `initial` to block outer-to-inner nesting leaks,
  // consumer `style["--cols"]` / `style["--cell-min"]` always land directly on `[data-grid]`.
  const gridVarStyle = hasGridVars
    ? ({
        "--cols": resolvedCols,
        "--_cols": fallbackCols,
        "--cell-min": resolvedCellMin,
      } as CSSProperties)
    : undefined
  const mergedGridStyle =
    fallbackCols !== undefined || min !== undefined
      ? ({
          "--_cols": fallbackCols,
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

export type CellPattern = "hatched" | "dotted"

export interface CellProps extends ComponentProps<"div"> {
  /** Column span (`--span`), clamped safely to `--cols`/`--_cols` inside fixed-column `[data-grid]`. */
  span?: number
  /** Row span (`--row-span`). */
  rowSpan?: number
  /** Apply default cell padding (`--cell-pad`); defaults to `true`. */
  padded?: boolean
  /** Optional 0-JS CSS background texture (`"hatched"` or `"dotted"`), useful for architectural breaks or decorative filler cells. */
  pattern?: CellPattern
}

/** Local grid cell primitive (`data-cell`, ADR 0004 Namespace 4). */
export function Cell({
  span,
  rowSpan,
  padded = true,
  pattern,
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
      data-pattern={pattern}
      className={cn("min-w-0", className)}
      style={cellStyle}
      {...props}
    />
  )
}

export type GridMarkFinish = "crosshair" | "dots"

export interface GridMarkProps extends Omit<
  ComponentProps<"span">,
  "children"
> {
  /** 1-based CSS Grid column line (e.g. `1` = leading edge, `columns + 1` = trailing edge). */
  col: number
  /** 1-based CSS Grid row line (e.g. `1` = top edge, `rows + 1` = bottom edge). */
  row: number
  /** Optional finish override (`"crosshair"` or `"dots"`). Defaults to `"crosshair"`, or inherits `"dots"` from `<Grid marks="dots">`. */
  finish?: GridMarkFinish
}

/**
 * Pure-CSS 0-JS explicit grid-line intersection mark (`data-grid-mark`, ADR 0004
 * Namespace 4). Anchors to any `(col, row)` CSS Grid line in both LTR and RTL
 * via logical inset with zero observers and zero impact on cell auto-flow.
 */
export function GridMark({
  col,
  row,
  finish,
  className,
  style,
  ...props
}: GridMarkProps) {
  return (
    <span
      aria-hidden="true"
      data-grid-mark=""
      data-grid-mark-finish={finish}
      className={cn("pointer-events-none", className)}
      style={
        {
          "--mark-col": col,
          "--mark-row": row,
          ...style,
        } as CSSProperties
      }
      {...props}
    />
  )
}
