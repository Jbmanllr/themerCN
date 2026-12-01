"use client"

// Viewport hook for the Themer shell's desktop-vs-mobile-drawer switch.
// Separate from hooks/use-is-mobile.ts, which stays fixed for the built-in
// Dashboard Preview examples.

import { useCallback, useMemo, useSyncExternalStore } from "react"
import {
  getEffectiveMobileBreakpointPx,
  resolveMobileBreakpoint,
  resolveTriggerBreakpoints,
  resolveTriggerCorner,
} from "../config/settings"
import { usePreferencesStore } from "../stores/preferences-store"
import type {
  ThemerBreakpoint,
  ThemerMobileBreakpoint,
  ThemerTriggerCorner,
} from "../types"
import { useThemerContext } from "./use-themer-context"
import { useThemerLayout } from "./use-themer-layout"

function subscribeNoop() {
  return () => {}
}

function getServerSnapshot() {
  return false
}

/** Resolved mobile drawer breakpoint: user override over Host prop over `"md"`. */
export function useMobileBreakpoint(): ThemerMobileBreakpoint {
  const { config } = useThemerContext()
  const userChoice = usePreferencesStore((state) => state.mobileBreakpoint)
  return resolveMobileBreakpoint(userChoice, config.mobileBreakpoint)
}

/**
 * Whether the Themer UI should render as the mobile bottom drawer at the
 * current viewport width, respecting the contextual 768 px floor on sidebar
 * Themer layouts (Workspace, Overlay, Push).
 */
export function useIsMobileDrawer(): boolean {
  const breakpoint = useMobileBreakpoint()
  const layout = useThemerLayout()
  const effectivePx = getEffectiveMobileBreakpointPx(breakpoint, layout)

  const query =
    effectivePx > 0 && Number.isFinite(effectivePx)
      ? `(max-width: ${effectivePx - 1}px)`
      : null

  const subscribe = useCallback(
    (onStoreChange: () => void) => {
      if (!query) return subscribeNoop()
      const media = window.matchMedia(query)
      media.addEventListener("change", onStoreChange)
      return () => media.removeEventListener("change", onStoreChange)
    },
    [query]
  )

  const getSnapshot = useCallback(() => {
    if (effectivePx === Number.POSITIVE_INFINITY) return true
    if (!query) return false
    return window.matchMedia(query).matches
  }, [effectivePx, query])

  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
}

/** Resolved floating trigger breakpoint slices (user over Host over all 6). */
export function useTriggerBreakpoints(): ThemerBreakpoint[] {
  const { config } = useThemerContext()
  const userChoice = usePreferencesStore((state) => state.triggerBreakpoints)
  return useMemo(
    () => resolveTriggerBreakpoints(userChoice, config.triggerBreakpoints),
    [userChoice, config.triggerBreakpoints]
  )
}

/** Resolved floating trigger corner (user over Host over `"bottom-right"`). */
export function useTriggerCorner(): ThemerTriggerCorner {
  const { config } = useThemerContext()
  const userChoice = usePreferencesStore((state) => state.triggerCorner)
  return resolveTriggerCorner(userChoice, config.triggerCorner)
}

const BREAKPOINT_MIN_QUERIES: readonly [ThemerBreakpoint, string][] = [
  ["2xl", "(min-width: 1536px)"],
  ["xl", "(min-width: 1280px)"],
  ["lg", "(min-width: 1024px)"],
  ["md", "(min-width: 768px)"],
  ["sm", "(min-width: 640px)"],
]

function subscribeBreakpoint(onStoreChange: () => void) {
  const lists = BREAKPOINT_MIN_QUERIES.map(([, query]) =>
    window.matchMedia(query)
  )
  for (const media of lists) {
    media.addEventListener("change", onStoreChange)
  }
  return () => {
    for (const media of lists) {
      media.removeEventListener("change", onStoreChange)
    }
  }
}

function getBreakpointSnapshot(): ThemerBreakpoint {
  for (const [slice, query] of BREAKPOINT_MIN_QUERIES) {
    if (window.matchMedia(query).matches) return slice
  }
  return "xs"
}

function getBreakpointServerSnapshot(): ThemerBreakpoint {
  return "lg"
}

/**
 * Current Tailwind viewport width slice (`xs`..`2xl`). Mounted only inside
 * SettingsDialog so idle pages carry zero extra matchMedia listeners.
 */
export function useCurrentBreakpoint(): ThemerBreakpoint {
  return useSyncExternalStore(
    subscribeBreakpoint,
    getBreakpointSnapshot,
    getBreakpointServerSnapshot
  )
}
