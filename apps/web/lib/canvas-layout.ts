/**
 * Pure `lib`-layer state model and Tailwind layout class mappings for the
 * full-screen Playground's live Section Framing, Grid Mode, Grid Spacing,
 * Grid Columns, Canvas Width, and per-section override controls.
 *
 * Imports ZERO modules from `@/components` or `themercn`.
 */

import type { ContainerFramingId } from "@/lib/design-system"
import {
  isContainerFramingRecipeId,
  type CatalogFrameComposition,
} from "@/lib/framing-catalog"

export type SectionFramingControl = "global" | CatalogFrameComposition
export type SectionSizeOption = "default" | "sm"
export type CanvasGridMode = "seamless" | "gapped"
export type CanvasGridGap = "tight" | "normal" | "relaxed" | "wide" | "airy"
export type CanvasGridColumns = "auto" | "2" | "3" | "4"
export type CanvasWidthOption = "full" | "wide" | "focused"

export type SectionFramingOverride = "global" | ContainerFramingId
export type SectionFramingSelectValue = "follow" | SectionFramingOverride

export interface CanvasLayoutState {
  readonly sectionFraming: SectionFramingControl
  readonly sectionOverrides: Readonly<Record<string, SectionFramingOverride>>
  readonly sectionSize: SectionSizeOption
  readonly gridVariant: CanvasGridMode
  readonly gridMarks: boolean
  readonly gridGap: CanvasGridGap
  readonly gridCols: CanvasGridColumns
  readonly canvasWidth: CanvasWidthOption
}

export const DEFAULT_CANVAS_LAYOUT: CanvasLayoutState = {
  sectionFraming: "global",
  sectionOverrides: {},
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

const GRID_GAP_BY_VALUE = {
  tight: { value: "tight", label: "Tight", token: "8px", className: "gap-2" },
  normal: {
    value: "normal",
    label: "Normal",
    token: "16px",
    className: "gap-4",
  },
  relaxed: {
    value: "relaxed",
    label: "Relaxed",
    token: "24px",
    className: "gap-6",
  },
  wide: { value: "wide", label: "Wide", token: "32px", className: "gap-8" },
  airy: { value: "airy", label: "Airy", token: "48px", className: "gap-12" },
} as const satisfies Record<CanvasGridGap, GridGapOptionMeta>

export const CANVAS_GRID_GAP_OPTIONS: readonly GridGapOptionMeta[] = [
  GRID_GAP_BY_VALUE.tight,
  GRID_GAP_BY_VALUE.normal,
  GRID_GAP_BY_VALUE.relaxed,
  GRID_GAP_BY_VALUE.wide,
  GRID_GAP_BY_VALUE.airy,
] as const

export function getCanvasGridGapClass(gap: CanvasGridGap): string {
  return GRID_GAP_BY_VALUE[gap].className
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

const CANVAS_WIDTH_BY_VALUE = {
  full: { value: "full", label: "Full Screen", className: "w-full" },
  wide: {
    value: "wide",
    label: "1440px",
    className: "mx-auto w-full max-w-[1440px]",
  },
  focused: {
    value: "focused",
    label: "1120px",
    className: "mx-auto w-full max-w-6xl",
  },
} as const satisfies Record<CanvasWidthOption, CanvasWidthOptionMeta>

export const CANVAS_WIDTH_OPTIONS: readonly CanvasWidthOptionMeta[] = [
  CANVAS_WIDTH_BY_VALUE.full,
  CANVAS_WIDTH_BY_VALUE.wide,
  CANVAS_WIDTH_BY_VALUE.focused,
] as const

export function getCanvasWidthClass(width: CanvasWidthOption): string {
  return CANVAS_WIDTH_BY_VALUE[width].className
}

export const SECTION_FRAMING_SELECT_ITEMS: readonly {
  readonly value: SectionFramingSelectValue
  readonly label: string
}[] = [
  { value: "follow", label: "Follow Studio" },
  { value: "global", label: "Global (<html>)" },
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
    value === "follow" ||
    value === "global" ||
    isContainerFramingRecipeId(value)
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

/** Pure updater for per-section framing overrides (`"follow"` removes the override). */
export function applySectionOverride(
  prev: Readonly<Record<string, SectionFramingOverride>>,
  sectionId: string,
  next: SectionFramingSelectValue
): Readonly<Record<string, SectionFramingOverride>> {
  if (next === "follow") {
    if (!Object.hasOwn(prev, sectionId)) return prev
    const updated = { ...prev }
    delete updated[sectionId]
    return updated
  }
  return { ...prev, [sectionId]: next }
}

/** True when any Canvas Studio layout setting or per-section override diverges from defaults. */
export function isCanvasLayoutCustomized(state: CanvasLayoutState): boolean {
  return (
    state.sectionFraming !== DEFAULT_CANVAS_LAYOUT.sectionFraming ||
    Object.keys(state.sectionOverrides).length > 0 ||
    state.sectionSize !== DEFAULT_CANVAS_LAYOUT.sectionSize ||
    state.gridVariant !== DEFAULT_CANVAS_LAYOUT.gridVariant ||
    state.gridMarks !== DEFAULT_CANVAS_LAYOUT.gridMarks ||
    state.gridGap !== DEFAULT_CANVAS_LAYOUT.gridGap ||
    state.gridCols !== DEFAULT_CANVAS_LAYOUT.gridCols ||
    state.canvasWidth !== DEFAULT_CANVAS_LAYOUT.canvasWidth
  )
}
