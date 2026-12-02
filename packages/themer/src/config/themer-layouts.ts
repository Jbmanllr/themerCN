// What the Themer knows about each Themer layout, apart from its component
// (components/themer-ui/themer-ui.tsx maps a layout to its component): its name
// and icon in the layout switcher, whether it covers the Host page, and its
// minimum desktop width. Adding a layout means adding it to `ThemerLayout`
// (types/editor.ts), here, and to `LAYOUT_COMPONENTS`; both records are typed
// by the union, so the compiler lists what is missing.
//
// Contract:
// - The switcher lists THEMER_LAYOUTS in key order: only implemented layouts.
// - Layout resolution (user over Host over Toolbar) lives in
//   PREFERENCE_SCHEMA / resolveSetting (config/settings.ts).
//
// See: packages/themer/ARCHITECTURE.md ("Themer layouts").

import {
  Layers2,
  LayoutPanelLeft,
  PanelTop,
  SquareSplitHorizontal,
  type LucideIcon,
} from "lucide-react"
import type { ThemerLayout, ThemerMobileBreakpoint } from "../types"
import { MOBILE_BREAKPOINT_PX, SIDEBAR_MIN_DESKTOP_PX } from "./settings"

interface ThemerLayoutDefinition {
  /** Name in the layout switcher. */
  label: string
  /** Icon in the layout switcher (its trigger shows the current one). */
  icon: LucideIcon
  /**
   * The layout hides the Host page, so the page is paused while it is open
   * (Lenis smooth scroll). In-place layouts leave the page usable.
   */
  coversPage: boolean
  /** Minimum desktop viewport width (px) required before falling back to the mobile drawer. */
  minDesktopPx: number
}

export const THEMER_LAYOUTS: Record<ThemerLayout, ThemerLayoutDefinition> = {
  workspace: {
    label: "Workspace",
    icon: LayoutPanelLeft,
    coversPage: true,
    minDesktopPx: SIDEBAR_MIN_DESKTOP_PX,
  },
  overlay: {
    label: "Overlay",
    icon: Layers2,
    coversPage: false,
    minDesktopPx: SIDEBAR_MIN_DESKTOP_PX,
  },
  push: {
    label: "Push",
    icon: SquareSplitHorizontal,
    coversPage: false,
    minDesktopPx: SIDEBAR_MIN_DESKTOP_PX,
  },
  toolbar: {
    label: "Toolbar",
    icon: PanelTop,
    coversPage: false,
    minDesktopPx: 0,
  },
}

/**
 * Effective pixel threshold below which the mobile drawer opens:
 * - `0`: never mobile (only reachable for layouts with `minDesktopPx === 0` and `"never"`).
 * - `Infinity`: always mobile (`"always"`).
 * - Finite px: mobile when `viewport < px`.
 */
export function getEffectiveMobileBreakpointPx(
  breakpoint: ThemerMobileBreakpoint,
  layout: ThemerLayout
): number {
  const px = MOBILE_BREAKPOINT_PX[breakpoint]
  const floor = THEMER_LAYOUTS[layout].minDesktopPx
  return px < floor ? floor : px
}

/**
 * Whether the chosen breakpoint is below the active layout's desktop floor,
 * so the floor clamps the effective threshold.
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
