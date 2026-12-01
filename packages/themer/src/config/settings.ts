// Settings dialog categories and configurable preferences metadata.
// Kept outside config/constants.ts so isolated entries (head-script, next)
// never bundle settings metadata, UI icons, or lookup tables.

import type { ThemerLayout, ThemerMobileBreakpoint } from "../types"
import { THEMER_MOBILE_BREAKPOINTS } from "../types/editor"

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

export const MOBILE_BREAKPOINT_OPTIONS: readonly {
  value: ThemerMobileBreakpoint
  label: string
}[] = [
  { value: "never", label: "Always desktop" },
  { value: "sm", label: "sm · 640 px" },
  { value: "md", label: "md · 768 px" },
  { value: "lg", label: "lg · 1024 px" },
  { value: "xl", label: "xl · 1280 px" },
  { value: "2xl", label: "2xl · 1536 px" },
  { value: "always", label: "Always mobile" },
]

export const MOBILE_BREAKPOINT_LABELS: Record<ThemerMobileBreakpoint, string> =
  Object.fromEntries(
    MOBILE_BREAKPOINT_OPTIONS.map((option) => [option.value, option.label])
  ) as Record<ThemerMobileBreakpoint, string>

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
