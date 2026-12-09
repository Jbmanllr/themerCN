/**
 * Pure `lib`-layer state model and Tailwind layout class mappings for the
 * full-screen Playground's live Section Framing, Grid Mode, Grid Spacing,
 * Grid Columns, and Canvas Width controls.
 *
 * Imports ZERO modules from `@/components` or `themercn`.
 */

import type { ContainerFramingId } from "@/lib/design-system"
import type { CatalogFrameComposition } from "@/lib/framing-catalog"

export type SectionFramingControl = "global" | CatalogFrameComposition
export type SectionSizeOption = "default" | "sm"
export type CanvasGridMode = "seamless" | "gapped"
export type CanvasGridGap = "tight" | "normal" | "relaxed" | "wide" | "airy"
export type CanvasGridColumns = "auto" | "2" | "3" | "4"
export type CanvasWidthOption = "full" | "wide" | "focused"

export interface CanvasLayoutState {
  readonly sectionFraming: SectionFramingControl
  readonly sectionSize: SectionSizeOption
  readonly gridVariant: CanvasGridMode
  readonly gridMarks: boolean
  readonly gridGap: CanvasGridGap
  readonly gridCols: CanvasGridColumns
  readonly canvasWidth: CanvasWidthOption
}

export const DEFAULT_CANVAS_LAYOUT: CanvasLayoutState = {
  sectionFraming: "global",
  sectionSize: "default",
  gridVariant: "seamless",
  gridMarks: true,
  gridGap: "relaxed",
  gridCols: "auto",
  canvasWidth: "full",
}

export interface GridGapOptionMeta {
  readonly value: CanvasGridGap
  readonly label: string
  readonly token: string
  readonly className: string
}

export const CANVAS_GRID_GAP_OPTIONS: readonly GridGapOptionMeta[] = [
  { value: "tight", label: "Tight", token: "8px", className: "gap-2" },
  { value: "normal", label: "Normal", token: "16px", className: "gap-4" },
  { value: "relaxed", label: "Relaxed", token: "24px", className: "gap-6" },
  { value: "wide", label: "Wide", token: "32px", className: "gap-8" },
  { value: "airy", label: "Airy", token: "48px", className: "gap-12" },
] as const

export const CANVAS_GRID_GAP_CLASS: Readonly<Record<CanvasGridGap, string>> = {
  tight: "gap-2",
  normal: "gap-4",
  relaxed: "gap-6",
  wide: "gap-8",
  airy: "gap-12",
}

export interface GridColumnsOptionMeta {
  readonly value: CanvasGridColumns
  readonly label: string
}

export const CANVAS_GRID_COLUMN_OPTIONS: readonly GridColumnsOptionMeta[] = [
  { value: "auto", label: "Auto" },
  { value: "2", label: "2 Cols" },
  { value: "3", label: "3 Cols" },
  { value: "4", label: "4 Cols" },
] as const

export interface CanvasWidthOptionMeta {
  readonly value: CanvasWidthOption
  readonly label: string
  readonly className: string
}

export const CANVAS_WIDTH_OPTIONS: readonly CanvasWidthOptionMeta[] = [
  { value: "full", label: "Full Screen", className: "w-full" },
  {
    value: "wide",
    label: "1440px",
    className: "mx-auto w-full max-w-[1440px]",
  },
  { value: "focused", label: "1120px", className: "mx-auto w-full max-w-6xl" },
] as const

export const CANVAS_WIDTH_CLASS: Readonly<Record<CanvasWidthOption, string>> = {
  full: "w-full",
  wide: "mx-auto w-full max-w-[1440px]",
  focused: "mx-auto w-full max-w-6xl",
}

export type SectionFramingSelectValue = "global" | ContainerFramingId

export const SECTION_FRAMING_SELECT_ITEMS: readonly {
  readonly value: SectionFramingSelectValue
  readonly label: string
}[] = [
  { value: "global", label: "Inherit global" },
  { value: "unified", label: "Unified" },
  { value: "nested", label: "Nested" },
  { value: "segmented", label: "Segmented" },
  { value: "outboard", label: "Outboard" },
  { value: "detached", label: "Detached" },
  { value: "open", label: "Open" },
  { value: "sleeve", label: "Sleeve" },
  { value: "immersive", label: "Immersive" },
] as const

export function isSectionSizeOption(
  value: unknown
): value is SectionSizeOption {
  return value === "default" || value === "sm"
}

export function isCanvasGridMode(value: unknown): value is CanvasGridMode {
  return value === "seamless" || value === "gapped"
}

export function isCanvasGridGap(value: unknown): value is CanvasGridGap {
  return (
    value === "tight" ||
    value === "normal" ||
    value === "relaxed" ||
    value === "wide" ||
    value === "airy"
  )
}

export function isCanvasGridColumns(
  value: unknown
): value is CanvasGridColumns {
  return value === "auto" || value === "2" || value === "3" || value === "4"
}

export function isCanvasWidthOption(
  value: unknown
): value is CanvasWidthOption {
  return value === "full" || value === "wide" || value === "focused"
}

export function isSectionFramingSelectValue(
  value: unknown
): value is SectionFramingSelectValue {
  return (
    value === "global" ||
    value === "unified" ||
    value === "nested" ||
    value === "segmented" ||
    value === "outboard" ||
    value === "detached" ||
    value === "open" ||
    value === "sleeve" ||
    value === "immersive"
  )
}

/**
 * Resolves a responsive grid column class honoring the user's live Canvas
 * Column override while falling back cleanly to each section's natural track
 * layout when `gridCols === "auto"`.
 */
export function resolveGridColsClass(
  gridCols: CanvasGridColumns,
  autoClass: string
): string {
  switch (gridCols) {
    case "auto":
      return autoClass
    case "2":
      return "grid-cols-[minmax(0,1fr)] md:grid-cols-2"
    case "3":
      return "grid-cols-[minmax(0,1fr)] md:grid-cols-2 xl:grid-cols-3"
    case "4":
      return "grid-cols-[minmax(0,1fr)] sm:grid-cols-2 xl:grid-cols-4"
    default: {
      const _exhaustive: never = gridCols
      return _exhaustive
    }
  }
}

/**
 * Returns the vertical stack spacing class matching the selected Grid Spacing
 * scale so sibling blocks and rows breathe together proportionally.
 */
export function resolveStackGapClass(gridGap: CanvasGridGap): string {
  return CANVAS_GRID_GAP_CLASS[gridGap]
}

/** True when any Canvas Studio layout setting diverges from defaults. */
export function isCanvasLayoutCustomized(state: CanvasLayoutState): boolean {
  return (
    state.sectionFraming !== DEFAULT_CANVAS_LAYOUT.sectionFraming ||
    state.sectionSize !== DEFAULT_CANVAS_LAYOUT.sectionSize ||
    state.gridVariant !== DEFAULT_CANVAS_LAYOUT.gridVariant ||
    state.gridMarks !== DEFAULT_CANVAS_LAYOUT.gridMarks ||
    state.gridGap !== DEFAULT_CANVAS_LAYOUT.gridGap ||
    state.gridCols !== DEFAULT_CANVAS_LAYOUT.gridCols ||
    state.canvasWidth !== DEFAULT_CANVAS_LAYOUT.canvasWidth
  )
}
