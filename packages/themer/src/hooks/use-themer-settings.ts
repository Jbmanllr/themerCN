"use client"

// Resolved Host-overridable preferences for the floating trigger and toggle
// shortcut (user override over Host prop over library default).

import { useMemo } from "react"
import {
  resolveTriggerBreakpoints,
  resolveTriggerCorner,
} from "../config/settings"
import { usePreferencesStore } from "../stores/preferences-store"
import type { ThemerBreakpoint, ThemerTriggerCorner } from "../types"
import { resolveToggleShortcut } from "../utils/shortcuts"
import { useThemerContext } from "./use-themer-context"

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

/**
 * Active toggle shortcut string: valid user override over Host default over
 * `SHORTCUTS.toggle`.
 */
export function useToggleShortcut(): string {
  const { config } = useThemerContext()
  const userChoice = usePreferencesStore((state) => state.toggleShortcut)
  return resolveToggleShortcut(userChoice, config.shortcut)
}
