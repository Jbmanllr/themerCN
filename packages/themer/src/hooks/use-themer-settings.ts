"use client"

// Resolved Host-overridable preferences for the floating trigger and toggle
// shortcut (user override over Host prop over library default).

import { useMemo } from "react"
import {
  resolveThemerTheme,
  resolveTriggerBreakpoints,
  resolveTriggerCorner,
} from "../config/settings"
import { usePreferencesStore } from "../stores/preferences-store"
import type {
  PreferencesState,
  ThemerBreakpoint,
  ThemerConfig,
  ThemerTheme,
  ThemerTriggerCorner,
} from "../types"
import { resolveToggleShortcut } from "../utils/shortcuts"
import { useThemerContext } from "./use-themer-context"

/**
 * Resolve one Host-overridable preference: user store choice over Host prop
 * over library default. Shared by layout, drawer, trigger, and shortcut hooks.
 */
export function useResolvedSetting<
  PrefKey extends keyof PreferencesState,
  ConfigKey extends keyof ThemerConfig,
  Result,
>(
  prefKey: PrefKey,
  configKey: ConfigKey,
  resolve: (
    userChoice: PreferencesState[PrefKey],
    hostDefault: ThemerConfig[ConfigKey]
  ) => Result
): Result {
  const { config } = useThemerContext()
  const userChoice = usePreferencesStore((state) => state[prefKey])
  return resolve(userChoice, config[configKey])
}

export function useTriggerBreakpoints(): ThemerBreakpoint[] {
  const { config } = useThemerContext()
  const userChoice = usePreferencesStore((state) => state.triggerBreakpoints)
  return useMemo(
    () => resolveTriggerBreakpoints(userChoice, config.triggerBreakpoints),
    [userChoice, config.triggerBreakpoints]
  )
}

export function useTriggerCorner(): ThemerTriggerCorner {
  return useResolvedSetting(
    "triggerCorner",
    "triggerCorner",
    resolveTriggerCorner
  )
}

export function useToggleShortcut(): string {
  return useResolvedSetting("toggleShortcut", "shortcut", resolveToggleShortcut)
}

export function useThemerTheme(): ThemerTheme {
  return useResolvedSetting("themerTheme", "themerTheme", resolveThemerTheme)
}
