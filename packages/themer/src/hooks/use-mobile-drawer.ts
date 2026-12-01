"use client"

// Viewport hook for the Themer shell's desktop-vs-mobile-drawer switch.
// Separate from hooks/use-is-mobile.ts, which stays fixed for the built-in
// Dashboard Preview examples.

import { useCallback, useSyncExternalStore } from "react"
import {
  getEffectiveMobileBreakpointPx,
  resolveMobileBreakpoint,
} from "../config/settings"
import { usePreferencesStore } from "../stores/preferences-store"
import type { ThemerMobileBreakpoint } from "../types"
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
