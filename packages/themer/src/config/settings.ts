// Settings dialog categories and configurable preferences metadata.
// Kept outside config/constants.ts so isolated entries (head-script, next)
// never bundle settings metadata, UI icons, or lookup tables.

import type {
  ColorFormat,
  HistoryDebounceMs,
  HistoryLimit,
  PackageManager,
  TailwindVersion,
  ThemerBreakpoint,
  ThemerLayout,
  ThemerMobileBreakpoint,
  ThemerSidebarSide,
  ThemerToolbarPosition,
  ThemerTriggerCorner,
} from "../types"
import {
  COLOR_SELECTOR_TABS,
  HISTORY_DEBOUNCE_OPTIONS,
  HISTORY_LIMITS,
  PACKAGE_MANAGERS,
  THEMER_BREAKPOINTS,
  THEMER_MOBILE_BREAKPOINTS,
  THEMER_SIDEBAR_SIDES,
  THEMER_TOOLBAR_POSITIONS,
  THEMER_TRIGGER_CORNERS,
  type ColorSelectorTab,
} from "../types/editor"
import { COLOR_FORMATS, TAILWIND_VERSIONS } from "../types/theme"

/** Builds a runtime union type guard backed by a Set for O(1) lookups. */
export function isOneOf<const T extends readonly (string | number)[]>(
  values: T
): (value: unknown) => value is T[number] {
  const allowed: ReadonlySet<unknown> = new Set(values)
  return (value: unknown): value is T[number] => allowed.has(value)
}

/**
 * Resolves a Host-overridable preference: valid user override over valid Host
 * default over the library fallback.
 */
export function resolvePreference<T>(
  userChoice: unknown,
  hostDefault: unknown,
  fallback: T,
  guard: (value: unknown) => value is T
): T {
  if (guard(userChoice)) return userChoice
  if (guard(hostDefault)) return hostDefault
  return fallback
}

/**
 * Canonical Tailwind v4 minimum viewport widths (in px) for every breakpoint
 * above `xs`. Every label, range description, drawer threshold, and media query
 * derives from this table.
 */
const BREAKPOINT_MIN_PX = {
  sm: 640,
  md: 768,
  lg: 1024,
  xl: 1280,
  "2xl": 1536,
} as const satisfies Record<Exclude<ThemerBreakpoint, "xs">, number>

/** Ordered largest-to-smallest `(min-width)` queries for live slice detection. */
export const BREAKPOINT_MIN_QUERIES: readonly (readonly [
  Exclude<ThemerBreakpoint, "xs">,
  string,
])[] = (["2xl", "xl", "lg", "md", "sm"] as const).map(
  (bp) => [bp, `(min-width: ${BREAKPOINT_MIN_PX[bp]}px)`] as const
)

/**
 * Default mobile drawer breakpoint: `md` (768 px), so tablets and smaller
 * laptops stay in desktop layouts instead of switching to the mobile drawer.
 */
const DEFAULT_MOBILE_BREAKPOINT: ThemerMobileBreakpoint = "md"

/**
 * Stock @workspace/ui Sidebar turns into a Sheet below 768 px, so sidebar
 * Themer layouts (workspace, overlay, push) cannot run below 768 px.
 */
export const SIDEBAR_MIN_DESKTOP_PX = BREAKPOINT_MIN_PX.md

const MOBILE_BREAKPOINT_PX: Record<ThemerMobileBreakpoint, number> = {
  never: 0,
  ...BREAKPOINT_MIN_PX,
  always: Number.POSITIVE_INFINITY,
}

export const MOBILE_BREAKPOINT_LABELS: Record<ThemerMobileBreakpoint, string> =
  {
    never: "Always desktop",
    sm: `sm · ${BREAKPOINT_MIN_PX.sm} px`,
    md: `md · ${BREAKPOINT_MIN_PX.md} px`,
    lg: `lg · ${BREAKPOINT_MIN_PX.lg} px`,
    xl: `xl · ${BREAKPOINT_MIN_PX.xl} px`,
    "2xl": `2xl · ${BREAKPOINT_MIN_PX["2xl"]} px`,
    always: "Always mobile",
  }

export const MOBILE_BREAKPOINT_OPTIONS: readonly {
  value: ThemerMobileBreakpoint
  label: string
}[] = THEMER_MOBILE_BREAKPOINTS.map((value) => ({
  value,
  label: MOBILE_BREAKPOINT_LABELS[value],
}))

export const isThemerMobileBreakpoint = isOneOf(THEMER_MOBILE_BREAKPOINTS)

export function resolveMobileBreakpoint(
  userChoice: unknown,
  hostDefault: unknown
): ThemerMobileBreakpoint {
  return resolvePreference(
    userChoice,
    hostDefault,
    DEFAULT_MOBILE_BREAKPOINT,
    isThemerMobileBreakpoint
  )
}

/**
 * Whether the chosen breakpoint is below 768 px while a sidebar layout is
 * active, so the 768 px sidebar floor clamps the effective threshold.
 */
export function isSidebarBreakpointClamped(
  breakpoint: ThemerMobileBreakpoint,
  layout: ThemerLayout
): boolean {
  return (
    getEffectiveMobileBreakpointPx(breakpoint, layout) !==
    MOBILE_BREAKPOINT_PX[breakpoint]
  )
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
const DEFAULT_TRIGGER_BREAKPOINTS: readonly ThemerBreakpoint[] =
  THEMER_BREAKPOINTS

const DEFAULT_TRIGGER_CORNER: ThemerTriggerCorner = "bottom-right"

export const THEMER_BREAKPOINT_META: readonly {
  id: ThemerBreakpoint
  label: string
  range: string
}[] = [
  { id: "xs", label: "xs", range: `< ${BREAKPOINT_MIN_PX.sm} px` },
  {
    id: "sm",
    label: "sm",
    range: `${BREAKPOINT_MIN_PX.sm}–${BREAKPOINT_MIN_PX.md - 1} px`,
  },
  {
    id: "md",
    label: "md",
    range: `${BREAKPOINT_MIN_PX.md}–${BREAKPOINT_MIN_PX.lg - 1} px`,
  },
  {
    id: "lg",
    label: "lg",
    range: `${BREAKPOINT_MIN_PX.lg}–${BREAKPOINT_MIN_PX.xl - 1} px`,
  },
  {
    id: "xl",
    label: "xl",
    range: `${BREAKPOINT_MIN_PX.xl}–${BREAKPOINT_MIN_PX["2xl"] - 1} px`,
  },
  { id: "2xl", label: "2xl", range: `≥ ${BREAKPOINT_MIN_PX["2xl"]} px` },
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

export const isThemerBreakpoint = isOneOf(THEMER_BREAKPOINTS)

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

export const isThemerTriggerCorner = isOneOf(THEMER_TRIGGER_CORNERS)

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
  return resolvePreference(
    userChoice,
    hostDefault,
    DEFAULT_TRIGGER_CORNER,
    isThemerTriggerCorner
  )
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

const DEFAULT_SIDEBAR_SIDE: ThemerSidebarSide = "left"
const DEFAULT_TOOLBAR_POSITION: ThemerToolbarPosition = "top"

/** Physical edge opposite to the docked sidebar (where popups/tooltips open). */
export function getOppositeSidebarSide(
  side: ThemerSidebarSide
): ThemerSidebarSide {
  return side === "right" ? "left" : "right"
}

export const isThemerSidebarSide = isOneOf(THEMER_SIDEBAR_SIDES)

export function resolveSidebarSide(
  userChoice: unknown,
  hostDefault: unknown
): ThemerSidebarSide {
  return resolvePreference(
    userChoice,
    hostDefault,
    DEFAULT_SIDEBAR_SIDE,
    isThemerSidebarSide
  )
}

export const isThemerToolbarPosition = isOneOf(THEMER_TOOLBAR_POSITIONS)

export function resolveToolbarPosition(
  userChoice: unknown,
  hostDefault: unknown
): ThemerToolbarPosition {
  return resolvePreference(
    userChoice,
    hostDefault,
    DEFAULT_TOOLBAR_POSITION,
    isThemerToolbarPosition
  )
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

export const isHistoryLimit = isOneOf(HISTORY_LIMITS)
export const isHistoryDebounceMs = isOneOf(HISTORY_DEBOUNCE_OPTIONS)
export const isColorFormat: (value: unknown) => value is ColorFormat =
  isOneOf(COLOR_FORMATS)
export const isTailwindVersion: (value: unknown) => value is TailwindVersion =
  isOneOf(TAILWIND_VERSIONS)
export const isPackageManager: (value: unknown) => value is PackageManager =
  isOneOf(PACKAGE_MANAGERS)
export const isColorSelectorTab: (value: unknown) => value is ColorSelectorTab =
  isOneOf(COLOR_SELECTOR_TABS)

/** Color export formats supported by each Tailwind CSS version. */
export const COLOR_FORMATS_BY_TAILWIND: Record<
  TailwindVersion,
  readonly ColorFormat[]
> = {
  "3": ["hex", "rgb", "hsl"],
  "4": COLOR_FORMATS,
}

/**
 * `format` when Tailwind `version` supports it, else `"hsl"` (Tailwind v3
 * wraps variables in `hsl()` and has no oklch colour tokens).
 */
export function resolveColorFormatForTailwind(
  version: TailwindVersion,
  format: ColorFormat
): ColorFormat {
  return COLOR_FORMATS_BY_TAILWIND[version].includes(format) ? format : "hsl"
}
