"use client"

// Resolved Host-overridable preferences (user store choice over Host config
// prop over library default), driven by PREFERENCE_SCHEMA (config/settings.ts)
// with shortcut resolution delegated to utils/shortcuts.ts (ADR 0003).

import { useMemo } from "react"
import {
  PREFERENCE_SCHEMA,
  resolveSetting,
  type ExternalPreferenceKey,
  type HostSettingKey,
  type HostSettingValue,
} from "../config/settings"
import { usePreferencesStore } from "../stores/preferences-store"
import { resolveToggleShortcut } from "../utils/shortcuts"
import { useThemerContext } from "./use-themer-context"

export type ResolvedSettingKey = HostSettingKey | ExternalPreferenceKey

export type ResolvedSettingValue<K extends ResolvedSettingKey> =
  K extends HostSettingKey ? HostSettingValue<K> : string

/**
 * Resolves one Host-overridable preference: valid user override over valid
 * Host prop over library default, memoized on the setting's inputs so
 * normalized values (e.g. `triggerBreakpoints`) keep referential stability.
 */
export function useThemerSetting<K extends ResolvedSettingKey>(
  key: K
): ResolvedSettingValue<K> {
  const { config } = useThemerContext()
  const userChoice = usePreferencesStore((state) => state[key])
  const hostDefault = config[PREFERENCE_SCHEMA[key].hostKey]

  return useMemo(() => {
    if (key === "toggleShortcut") {
      return resolveToggleShortcut(
        userChoice,
        hostDefault
      ) as ResolvedSettingValue<K>
    }
    return resolveSetting(
      key,
      userChoice,
      hostDefault
    ) as ResolvedSettingValue<K>
  }, [key, userChoice, hostDefault])
}
