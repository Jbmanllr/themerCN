/**
 * Pure `lib`-layer state model and Tailwind layout class mappings for the
 * Playground's consumer-composed Partition Architecture (`Page` + `Section`
 * guides, rail width, vertical space), Meso Panel Framing (`Panel` /
 * `PanelSurface` global override, per-panel overrides, size), and local
 * `Grid` controls (`rules`, `edges`, `marks`, opt-in `exactVertices`, gap, cols).
 *
 * Imports ZERO modules from `@/components` or `themercn`.
 */

import type { ContainerFramingId } from "@/lib/design-system"
import {
  isContainerFramingRecipeId,
  type CatalogFrameComposition,
} from "@/lib/framing-catalog"

export type SectionGuideOption = "none" | "ruled" | "rails" | "grid"
export type CornerMarksOption =
  "none" | "extend" | "crosshair" | "brackets" | "crop" | "dots"
export type PageRailWidthOption = "default" | "wide" | "full"
export type PageSectionRhythmOption = "sm" | "default" | "lg"

export type PanelFramingControl = "global" | CatalogFrameComposition
export type PanelSizeOption = "default" | "sm"
export type PanelFramingOverride = "global" | ContainerFramingId
export type PanelFramingSelectValue = "follow" | PanelFramingOverride

export type CanvasGridRules = "none" | "rows" | "cols" | "rows cols"
export type CanvasGridEdges = "none" | "all" | "rounded" | "flush"
export type CanvasGridGap = "tight" | "normal" | "relaxed" | "wide" | "airy"
export type CanvasGridColumns = "auto" | "2" | "3" | "4"

export interface CanvasLayoutState {
  readonly railGuide: SectionGuideOption
  readonly railMarks: CornerMarksOption
  readonly railWidth: PageRailWidthOption
  readonly sectionRhythm: PageSectionRhythmOption
  readonly panelFraming: PanelFramingControl
  readonly panelOverrides: Readonly<Record<string, PanelFramingOverride>>
  readonly panelSize: PanelSizeOption
  readonly gridRules: CanvasGridRules
  readonly gridEdges: CanvasGridEdges
  readonly gridMarks: CornerMarksOption
  readonly gridExactVertices: boolean
  readonly gridGap: CanvasGridGap
  readonly gridCols: CanvasGridColumns
}

export const DEFAULT_CANVAS_LAYOUT: CanvasLayoutState = {
  railGuide: "none",
  railMarks: "none",
  railWidth: "default",
  sectionRhythm: "default",
  panelFraming: "global",
  panelOverrides: {},
  panelSize: "default",
  gridRules: "rows cols",
  gridEdges: "flush",
  gridMarks: "none",
  gridExactVertices: false,
  gridGap: "relaxed",
  gridCols: "auto",
}

export interface SectionGuideOptionMeta {
  readonly value: SectionGuideOption
  readonly label: string
}

export const SECTION_GUIDE_OPTIONS: readonly SectionGuideOptionMeta[] = [
  { value: "none", label: "Open" },
  { value: "ruled", label: "Ruled" },
  { value: "rails", label: "Rails" },
  { value: "grid", label: "Grid" },
] as const

export interface CornerMarksOptionMeta {
  readonly value: CornerMarksOption
  readonly label: string
}

export const CORNER_MARKS_OPTIONS: readonly CornerMarksOptionMeta[] = [
  { value: "none", label: "None" },
  { value: "extend", label: "Extend" },
  { value: "crosshair", label: "Crosshair" },
  { value: "brackets", label: "Brackets" },
  { value: "crop", label: "Crop" },
  { value: "dots", label: "Dots" },
] as const

export interface PageRailWidthOptionMeta {
  readonly value: PageRailWidthOption
  readonly label: string
}

export const PAGE_RAIL_WIDTH_OPTIONS: readonly PageRailWidthOptionMeta[] = [
  { value: "default", label: "1200px" },
  { value: "wide", label: "1440px" },
  { value: "full", label: "Full" },
] as const

export interface PageSectionRhythmOptionMeta {
  readonly value: PageSectionRhythmOption
  readonly label: string
}

export const PAGE_SECTION_RHYTHM_OPTIONS: readonly PageSectionRhythmOptionMeta[] =
  [
    { value: "sm", label: "Compact" },
    { value: "default", label: "Default" },
    { value: "lg", label: "Airy" },
  ] as const

export interface GridRulesOptionMeta {
  readonly value: CanvasGridRules
  readonly label: string
}

export const CANVAS_GRID_RULES_OPTIONS: readonly GridRulesOptionMeta[] = [
  { value: "rows cols", label: "Grid (rows + cols)" },
  { value: "rows", label: "Rows only" },
  { value: "cols", label: "Cols only" },
  { value: "none", label: "Gapped" },
] as const

export interface GridEdgesOptionMeta {
  readonly value: CanvasGridEdges
  readonly label: string
}

export const CANVAS_GRID_EDGES_OPTIONS: readonly GridEdgesOptionMeta[] = [
  { value: "flush", label: "Flush" },
  { value: "all", label: "All edges" },
  { value: "rounded", label: "Rounded" },
  { value: "none", label: "Inner only" },
] as const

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

export const PANEL_FRAMING_SELECT_ITEMS: readonly {
  readonly value: PanelFramingSelectValue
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

export function pageGuideToProps(guide: SectionGuideOption): {
  readonly rails: boolean
  readonly breaks: boolean
} {
  switch (guide) {
    case "none":
      return { rails: false, breaks: false }
    case "ruled":
      return { rails: false, breaks: true }
    case "rails":
      return { rails: true, breaks: false }
    case "grid":
      return { rails: true, breaks: true }
    default: {
      const _exhaustive: never = guide
      return _exhaustive
    }
  }
}

export function isSectionGuideOption(
  value: unknown
): value is SectionGuideOption {
  return (
    value === "none" ||
    value === "ruled" ||
    value === "rails" ||
    value === "grid"
  )
}

export function isCornerMarksOption(
  value: unknown
): value is CornerMarksOption {
  return (
    value === "none" ||
    value === "extend" ||
    value === "crosshair" ||
    value === "brackets" ||
    value === "crop" ||
    value === "dots"
  )
}

export function isPageRailWidthOption(
  value: unknown
): value is PageRailWidthOption {
  return value === "default" || value === "wide" || value === "full"
}

export function isPageSectionRhythmOption(
  value: unknown
): value is PageSectionRhythmOption {
  return value === "sm" || value === "default" || value === "lg"
}

export function isPanelSizeOption(value: unknown): value is PanelSizeOption {
  return value === "default" || value === "sm"
}

export function isCanvasGridRules(value: unknown): value is CanvasGridRules {
  return (
    value === "none" ||
    value === "rows" ||
    value === "cols" ||
    value === "rows cols"
  )
}

export function isCanvasGridEdges(value: unknown): value is CanvasGridEdges {
  return (
    value === "none" ||
    value === "all" ||
    value === "rounded" ||
    value === "flush"
  )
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

export function isPanelFramingSelectValue(
  value: unknown
): value is PanelFramingSelectValue {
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

/** Pure updater for per-panel framing overrides (`"follow"` removes the override). */
export function applyPanelOverride(
  prev: Readonly<Record<string, PanelFramingOverride>>,
  panelId: string,
  next: PanelFramingSelectValue
): Readonly<Record<string, PanelFramingOverride>> {
  if (next === "follow") {
    if (!Object.hasOwn(prev, panelId)) return prev
    const updated = { ...prev }
    delete updated[panelId]
    return updated
  }
  return { ...prev, [panelId]: next }
}

/** True when any Canvas Studio layout setting or per-panel override diverges from defaults. */
export function isCanvasLayoutCustomized(state: CanvasLayoutState): boolean {
  return (
    state.railGuide !== DEFAULT_CANVAS_LAYOUT.railGuide ||
    state.railMarks !== DEFAULT_CANVAS_LAYOUT.railMarks ||
    state.railWidth !== DEFAULT_CANVAS_LAYOUT.railWidth ||
    state.sectionRhythm !== DEFAULT_CANVAS_LAYOUT.sectionRhythm ||
    state.panelFraming !== DEFAULT_CANVAS_LAYOUT.panelFraming ||
    Object.keys(state.panelOverrides).length > 0 ||
    state.panelSize !== DEFAULT_CANVAS_LAYOUT.panelSize ||
    state.gridRules !== DEFAULT_CANVAS_LAYOUT.gridRules ||
    state.gridEdges !== DEFAULT_CANVAS_LAYOUT.gridEdges ||
    state.gridMarks !== DEFAULT_CANVAS_LAYOUT.gridMarks ||
    state.gridExactVertices !== DEFAULT_CANVAS_LAYOUT.gridExactVertices ||
    state.gridGap !== DEFAULT_CANVAS_LAYOUT.gridGap ||
    state.gridCols !== DEFAULT_CANVAS_LAYOUT.gridCols
  )
}
