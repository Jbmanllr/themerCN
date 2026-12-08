// Canonicalization and sidebar-sync helpers for 3-layer Theme state.
//
// Contract:
// - Pure `config` layer module importing only `../types` (ADR 0003); zero
//   `culori`, zero DOM, zero runtime side effects.
// - Shared by Preset resolution (`config/presets.ts`) and EditorStore actions
//   (`stores/editor-store.ts`) without mixing runtime state helpers into the
//   Preset registry module.

import type {
  ComponentFamilyId,
  ThemeColorKey,
  ThemeExpertOverrides,
  ThemeFamilyOverrides,
  ThemeModeStyles,
  ThemeStyles,
} from "../types"

const SIDEBAR_SYNC_MAP = {
  sidebar: "background",
  "sidebar-foreground": "foreground",
  "sidebar-primary": "primary",
  "sidebar-primary-foreground": "primary-foreground",
  "sidebar-accent": "accent",
  "sidebar-accent-foreground": "accent-foreground",
  "sidebar-border": "border",
  "sidebar-ring": "ring",
} as const satisfies Partial<Record<ThemeColorKey, ThemeColorKey>>

type SidebarSyncKey = keyof typeof SIDEBAR_SYNC_MAP

const SIDEBAR_SYNC_ENTRIES = Object.entries(SIDEBAR_SYNC_MAP) as Array<
  [SidebarSyncKey, (typeof SIDEBAR_SYNC_MAP)[SidebarSyncKey]]
>

function syncModeSidebar(styles: ThemeModeStyles): ThemeModeStyles {
  let next: ThemeModeStyles | null = null
  for (const [sidebarKey, baseKey] of SIDEBAR_SYNC_ENTRIES) {
    const baseValue = styles[baseKey]
    if (baseValue !== undefined && styles[sidebarKey] !== baseValue) {
      next ??= { ...styles }
      next[sidebarKey] = baseValue
    }
  }
  return next ?? styles
}

/**
 * Copy each base colour onto its sidebar twin in both modes (used when
 * `overrides.regionPolarity === "synced-sidebar"`). Returns the exact same
 * object when nothing changes. Zero colour parsing.
 */
export function applySidebarSync(styles: ThemeStyles): ThemeStyles {
  const light = syncModeSidebar(styles.light)
  const dark = syncModeSidebar(styles.dark)
  return light === styles.light && dark === styles.dark
    ? styles
    : { light, dark }
}

/** Return a canonical sparse copy of Layer 3 overrides with `undefined` stripped. */
export function pruneExpertOverrides(
  overrides: ThemeExpertOverrides | undefined
): ThemeExpertOverrides {
  if (!overrides) return {}
  const pruned: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(overrides)) {
    if (value !== undefined) pruned[key] = value
  }
  return pruned as ThemeExpertOverrides
}

/**
 * Return a canonical sparse copy of Family Overrides with `undefined` values
 * and empty family objects stripped so `{}` compares cleanly with `isDeepEqual`.
 */
export function pruneFamilyOverrides(
  familyOverrides: ThemeFamilyOverrides | undefined
): ThemeFamilyOverrides {
  if (!familyOverrides) return {}
  const pruned: Record<string, Record<string, unknown>> = {}
  for (const [family, overrides] of Object.entries(familyOverrides) as [
    ComponentFamilyId,
    Record<string, unknown> | undefined,
  ][]) {
    if (!overrides) continue
    const cleanFamily: Record<string, unknown> = {}
    for (const [key, value] of Object.entries(overrides)) {
      if (value !== undefined) cleanFamily[key] = value
    }
    if (Object.keys(cleanFamily).length > 0) {
      pruned[family] = cleanFamily
    }
  }
  return pruned as ThemeFamilyOverrides
}
