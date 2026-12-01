// What the Themer knows about each Themer layout, apart from its component
// (components/themer-ui/themer-ui.tsx maps a layout to its component): its name and icon in the
// layout switcher, whether it covers the Host page, and which layout is in
// force. Adding a layout means adding it to `ThemerLayout` (types/index.ts),
// here, and to `LAYOUT_COMPONENTS`; both records are typed by the union, so
// the compiler lists what is missing.
//
// Contract:
// - The switcher lists THEMER_LAYOUTS in key order: only implemented layouts.
// - The layout in force is the user's choice, else the Host's default, else
//   Toolbar. A value that names no layout here (a stale or hand-edited
//   preference, an untyped Host) is skipped, never rendered.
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
import { THEMER_LAYOUT_IDS } from "../types/editor"
import {
  isOneOf,
  MOBILE_BREAKPOINT_PX,
  resolvePreference,
  SIDEBAR_MIN_DESKTOP_PX,
} from "./settings"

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

const DEFAULT_THEMER_LAYOUT: ThemerLayout = "toolbar"

export const isThemerLayout = isOneOf(THEMER_LAYOUT_IDS)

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

/** The layout in force: the user's choice, else the Host's, else Toolbar. */
export function resolveThemerLayout(
  userChoice: unknown,
  hostDefault: unknown
): ThemerLayout {
  return resolvePreference(
    userChoice,
    hostDefault,
    DEFAULT_THEMER_LAYOUT,
    isThemerLayout
  )
}
