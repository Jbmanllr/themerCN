// Settings dialog categories and configurable preferences metadata.
// Kept outside config/constants.ts so isolated entries (head-script, next)
// never bundle settings metadata, UI icons, or lookup tables.

import type {
  HistoryDebounceMs,
  HistoryLimit,
  ThemerBreakpoint,
  ThemerLayout,
  ThemerMobileBreakpoint,
  ThemerSidebarSide,
  ThemerToolbarPosition,
  ThemerTriggerCorner,
} from "../types"
import {
  HISTORY_DEBOUNCE_OPTIONS,
  HISTORY_LIMITS,
  THEMER_BREAKPOINTS,
  THEMER_MOBILE_BREAKPOINTS,
  THEMER_SIDEBAR_SIDES,
  THEMER_TOOLBAR_POSITIONS,
  THEMER_TRIGGER_CORNERS,
} from "../types/editor"

export const SETTINGS_TABS = [
  { id: "layout", label: "Layout & Display" },
  { id: "trigger", label: "Floating Button" },
  { id: "editor", label: "Editor & Export" },
  { id: "shortcuts", label: "Shortcuts & Reset" },
] as const

export type SettingsTabId = (typeof SETTINGS_TABS)[number]["id"]

export function isSettingsTabId(value: unknown): value is SettingsTabId {
  return (
    typeof value === "string" && SETTINGS_TABS.some((tab) => tab.id === value)
  )
}

/**
 * Default mobile drawer breakpoint: `md` (768 px), so tablets and smaller
 * laptops stay in desktop layouts instead of switching to the mobile drawer.
 */
export const DEFAULT_MOBILE_BREAKPOINT: ThemerMobileBreakpoint = "md"

/**
 * Stock @workspace/ui Sidebar turns into a Sheet below 768 px, so sidebar
 * Themer layouts (workspace, overlay, push) cannot run below 768 px.
 */
export const SIDEBAR_MIN_DESKTOP_PX = 768

export const MOBILE_BREAKPOINT_PX: Record<ThemerMobileBreakpoint, number> = {
  never: 0,
  sm: 640,
  md: 768,
  lg: 1024,
  xl: 1280,
  "2xl": 1536,
  always: Number.POSITIVE_INFINITY,
}

export const MOBILE_BREAKPOINT_LABELS: Record<ThemerMobileBreakpoint, string> =
  {
    never: "Always desktop",
    sm: "sm · 640 px",
    md: "md · 768 px",
    lg: "lg · 1024 px",
    xl: "xl · 1280 px",
    "2xl": "2xl · 1536 px",
    always: "Always mobile",
  }

export const MOBILE_BREAKPOINT_OPTIONS: readonly {
  value: ThemerMobileBreakpoint
  label: string
}[] = THEMER_MOBILE_BREAKPOINTS.map((value) => ({
  value,
  label: MOBILE_BREAKPOINT_LABELS[value],
}))

export function isThemerMobileBreakpoint(
  value: unknown
): value is ThemerMobileBreakpoint {
  return (
    typeof value === "string" &&
    (THEMER_MOBILE_BREAKPOINTS as readonly string[]).includes(value)
  )
}

export function resolveMobileBreakpoint(
  userChoice: unknown,
  hostDefault: unknown
): ThemerMobileBreakpoint {
  if (isThemerMobileBreakpoint(userChoice)) return userChoice
  if (isThemerMobileBreakpoint(hostDefault)) return hostDefault
  return DEFAULT_MOBILE_BREAKPOINT
}

/**
 * Whether the chosen breakpoint is below 768 px while a sidebar layout is
 * active, so the 768 px sidebar floor clamps the effective threshold.
 */
export function isSidebarBreakpointClamped(
  breakpoint: ThemerMobileBreakpoint,
  layout: ThemerLayout
): boolean {
  if (layout === "toolbar") return false
  return MOBILE_BREAKPOINT_PX[breakpoint] < SIDEBAR_MIN_DESKTOP_PX
}

/**
 * Effective pixel threshold below which the mobile drawer opens:
 * - `0`: never mobile (only reachable for Toolbar with `"never"`).
 * - `Infinity`: always mobile (`"always"`).
 * - Finite px: mobile when `viewport < px`.
 */
export function getEffectiveMobileBreakpointPx(
  breakpoint: ThemerMobileBreakpoint,
  layout: ThemerLayout
): number {
  const px = MOBILE_BREAKPOINT_PX[breakpoint]
  if (layout !== "toolbar" && px < SIDEBAR_MIN_DESKTOP_PX) {
    return SIDEBAR_MIN_DESKTOP_PX
  }
  return px
}

/**
 * Floating trigger defaults: visible on all six Tailwind breakpoint slices
 * (including phones so touch users can open the mobile drawer) in the
 * bottom-right physical corner.
 */
export const DEFAULT_TRIGGER_BREAKPOINTS: readonly ThemerBreakpoint[] =
  THEMER_BREAKPOINTS

export const DEFAULT_TRIGGER_CORNER: ThemerTriggerCorner = "bottom-right"

export const THEMER_BREAKPOINT_META: readonly {
  id: ThemerBreakpoint
  label: string
  range: string
}[] = [
  { id: "xs", label: "xs", range: "< 640 px" },
  { id: "sm", label: "sm", range: "640–767 px" },
  { id: "md", label: "md", range: "768–1023 px" },
  { id: "lg", label: "lg", range: "1024–1279 px" },
  { id: "xl", label: "xl", range: "1280–1535 px" },
  { id: "2xl", label: "2xl", range: "≥ 1536 px" },
]

export const TRIGGER_BREAKPOINT_PRESETS: readonly {
  id: string
  label: string
  breakpoints: readonly ThemerBreakpoint[]
}[] = [
  {
    id: "all",
    label: "All",
    breakpoints: ["xs", "sm", "md", "lg", "xl", "2xl"],
  },
  {
    id: "gte-sm",
    label: "≥ sm",
    breakpoints: ["sm", "md", "lg", "xl", "2xl"],
  },
  {
    id: "gte-md",
    label: "≥ md",
    breakpoints: ["md", "lg", "xl", "2xl"],
  },
  {
    id: "desktop",
    label: "Desktop (≥ lg)",
    breakpoints: ["lg", "xl", "2xl"],
  },
  {
    id: "never",
    label: "Never",
    breakpoints: [],
  },
]

export const TRIGGER_CORNER_META: readonly {
  id: ThemerTriggerCorner
  label: string
}[] = [
  { id: "top-left", label: "Top left" },
  { id: "top-right", label: "Top right" },
  { id: "bottom-left", label: "Bottom left" },
  { id: "bottom-right", label: "Bottom right" },
]

/**
 * Static literal Tailwind classes for each physical corner (inside
 * `[data-themer dir="ltr"]`) so Tailwind v4 extracts every corner utility into
 * the compiled Themer stylesheet.
 */
export const TRIGGER_CORNER_CLASSES: Record<ThemerTriggerCorner, string> = {
  "top-left": "top-4 left-4",
  "top-right": "top-4 right-4",
  "bottom-left": "bottom-4 left-4",
  "bottom-right": "bottom-4 right-4",
}

/**
 * Static literal Tailwind visibility classes per breakpoint slice so Tailwind
 * v4 extracts every responsive display utility into the compiled Themer
 * stylesheet.
 */
const TRIGGER_VISIBILITY_SHOW: Record<ThemerBreakpoint, string> = {
  xs: "inline-flex",
  sm: "sm:inline-flex",
  md: "md:inline-flex",
  lg: "lg:inline-flex",
  xl: "xl:inline-flex",
  "2xl": "2xl:inline-flex",
}

const TRIGGER_VISIBILITY_HIDE: Record<ThemerBreakpoint, string> = {
  xs: "hidden",
  sm: "sm:hidden",
  md: "md:hidden",
  lg: "lg:hidden",
  xl: "xl:hidden",
  "2xl": "2xl:hidden",
}

export function isThemerBreakpoint(value: unknown): value is ThemerBreakpoint {
  return (
    typeof value === "string" &&
    (THEMER_BREAKPOINTS as readonly string[]).includes(value)
  )
}

export function isThemerBreakpointList(
  value: unknown
): value is readonly ThemerBreakpoint[] {
  return Array.isArray(value) && value.every(isThemerBreakpoint)
}

/** Returns unique slices in canonical `xs..2xl` order. */
export function normalizeTriggerBreakpoints(
  breakpoints: readonly ThemerBreakpoint[]
): ThemerBreakpoint[] {
  const set = new Set(breakpoints)
  return THEMER_BREAKPOINTS.filter((bp) => set.has(bp))
}

export function isThemerTriggerCorner(
  value: unknown
): value is ThemerTriggerCorner {
  return (
    typeof value === "string" &&
    (THEMER_TRIGGER_CORNERS as readonly string[]).includes(value)
  )
}

export function resolveTriggerBreakpoints(
  userChoice: unknown,
  hostDefault: unknown
): ThemerBreakpoint[] {
  if (isThemerBreakpointList(userChoice)) {
    return normalizeTriggerBreakpoints(userChoice)
  }
  if (isThemerBreakpointList(hostDefault)) {
    return normalizeTriggerBreakpoints(hostDefault)
  }
  return [...DEFAULT_TRIGGER_BREAKPOINTS]
}

export function resolveTriggerCorner(
  userChoice: unknown,
  hostDefault: unknown
): ThemerTriggerCorner {
  if (isThemerTriggerCorner(userChoice)) return userChoice
  if (isThemerTriggerCorner(hostDefault)) return hostDefault
  return DEFAULT_TRIGGER_CORNER
}

/**
 * Computes the minimal show/hide visibility transitions across `xs..2xl`
 * breakpoint slices for the floating trigger.
 */
export function getTriggerVisibilityTransitions(
  breakpoints: readonly ThemerBreakpoint[]
): Partial<Record<ThemerBreakpoint, "show" | "hide">> {
  const active = new Set(breakpoints)
  const transitions: Partial<Record<ThemerBreakpoint, "show" | "hide">> = {}
  let visible: boolean | undefined

  for (const slice of THEMER_BREAKPOINTS) {
    const shouldShow = active.has(slice)
    if (shouldShow !== visible) {
      transitions[slice] = shouldShow ? "show" : "hide"
      visible = shouldShow
    }
  }

  return transitions
}

/**
 * Computes the minimal static Tailwind responsive display class list for an
 * arbitrary subset of `xs..2xl` breakpoint slices.
 */
export function getTriggerVisibilityClasses(
  breakpoints: readonly ThemerBreakpoint[]
): string {
  const transitions = getTriggerVisibilityTransitions(breakpoints)
  return THEMER_BREAKPOINTS.flatMap((slice) => {
    const state = transitions[slice]
    if (!state) return []
    return state === "show"
      ? [TRIGGER_VISIBILITY_SHOW[slice]]
      : [TRIGGER_VISIBILITY_HIDE[slice]]
  }).join(" ")
}

export const DEFAULT_SIDEBAR_SIDE: ThemerSidebarSide = "left"
export const DEFAULT_TOOLBAR_POSITION: ThemerToolbarPosition = "top"

export function isThemerSidebarSide(
  value: unknown
): value is ThemerSidebarSide {
  return (
    typeof value === "string" &&
    (THEMER_SIDEBAR_SIDES as readonly string[]).includes(value)
  )
}

export function resolveSidebarSide(
  userChoice: unknown,
  hostDefault: unknown
): ThemerSidebarSide {
  if (isThemerSidebarSide(userChoice)) return userChoice
  if (isThemerSidebarSide(hostDefault)) return hostDefault
  return DEFAULT_SIDEBAR_SIDE
}

export function isThemerToolbarPosition(
  value: unknown
): value is ThemerToolbarPosition {
  return (
    typeof value === "string" &&
    (THEMER_TOOLBAR_POSITIONS as readonly string[]).includes(value)
  )
}

export function resolveToolbarPosition(
  userChoice: unknown,
  hostDefault: unknown
): ThemerToolbarPosition {
  if (isThemerToolbarPosition(userChoice)) return userChoice
  if (isThemerToolbarPosition(hostDefault)) return hostDefault
  return DEFAULT_TOOLBAR_POSITION
}

export const DEFAULT_HISTORY_LIMIT: HistoryLimit = 30
export const DEFAULT_HISTORY_DEBOUNCE_MS: HistoryDebounceMs = 500

export const HISTORY_LIMIT_LABELS: Record<string, string> = Object.fromEntries(
  HISTORY_LIMITS.map((limit) => [String(limit), `${limit} entries`])
)

export const HISTORY_DEBOUNCE_LABELS: Record<string, string> =
  Object.fromEntries(
    HISTORY_DEBOUNCE_OPTIONS.map((ms) => [
      String(ms),
      ms === 0 ? "0 ms (every edit)" : `${ms} ms`,
    ])
  )

export function isHistoryLimit(value: unknown): value is HistoryLimit {
  return (
    typeof value === "number" &&
    (HISTORY_LIMITS as readonly number[]).includes(value)
  )
}

export function isHistoryDebounceMs(
  value: unknown
): value is HistoryDebounceMs {
  return (
    typeof value === "number" &&
    (HISTORY_DEBOUNCE_OPTIONS as readonly number[]).includes(value)
  )
}
