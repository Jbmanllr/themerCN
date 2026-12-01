"use client"

// Viewport hook fixed at 1280 px for the built-in Dashboard Preview examples
// (components/preview/examples/dashboard/). The Themer shell's configurable
// desktop-vs-mobile-drawer switch lives in hooks/use-mobile-drawer.ts.

import { useSyncExternalStore } from "react"

const MOBILE_BREAKPOINT = 1280

const MOBILE_QUERY = `(max-width: ${MOBILE_BREAKPOINT - 1}px)`

function subscribe(onStoreChange: () => void) {
  const media = window.matchMedia(MOBILE_QUERY)
  media.addEventListener("change", onStoreChange)
  return () => media.removeEventListener("change", onStoreChange)
}

function getSnapshot() {
  return window.matchMedia(MOBILE_QUERY).matches
}

function getServerSnapshot() {
  return false
}

/**
 * Hook to detect mobile viewport. Reads the media query with
 * useSyncExternalStore, so a component that mounts while the editor is open
 * gets the right value on its first render; the server snapshot is false.
 */
export function useIsMobile(): boolean {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
}
