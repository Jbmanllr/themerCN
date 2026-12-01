// LocalStorage warning guard and `<ns>:color-mode` persistence shared by
// persisted stores (stores/persist-options.ts), ColorModeProvider
// (components/color-mode.tsx), and full data reset (stores/hydrate.ts).

import { COLOR_MODE_RECORD, colorModeRecordHost } from "../config/constants"
import type { ThemeMode } from "../types"
import { isProduction } from "./is-production"

let storageWarned = false

/**
 * Warn once per page in development when localStorage throws
 * (QuotaExceededError, SecurityError) so edits still apply without crashing.
 */
export function warnLocalStorageOnce(error: unknown): void {
  if (storageWarned || isProduction()) return
  storageWarned = true
  console.warn(
    "[themercn] localStorage is unavailable, so Themer changes are not saved.",
    error
  )
}

/**
 * Sync `<ns>:color-mode` in localStorage and the head script's
 * `window[COLOR_MODE_RECORD]` cache. Skips writes when the cached value
 * already matches `next` (preserving ADR 0002's 0-write Page load contract)
 * unless `force` is set (used by explicit full-data reset).
 */
export function syncStoredColorMode(
  storageKey: string,
  next: ThemeMode | null,
  { force = false }: { force?: boolean } = {}
): void {
  const record = (colorModeRecordHost()[COLOR_MODE_RECORD] ??= {})
  if (!force && record[storageKey] === next) return
  try {
    if (next === null) localStorage.removeItem(storageKey)
    else localStorage.setItem(storageKey, next)
    record[storageKey] = next
  } catch (error) {
    // Storage unavailable: the reload paints the Host's own mode.
    warnLocalStorageOnce(error)
  }
}
