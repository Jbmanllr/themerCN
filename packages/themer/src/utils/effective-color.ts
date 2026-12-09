// Canonical effective-colour resolver honoring `RegionPolarity`
// (`matched`, `synced-sidebar`, `inverted-sidebar`, `inverted-overlays`).
//
// Contract:
// - Pure `utils` layer module importing ONLY `../types` (ADR 0003).
// - Zero `culori` / colour-parsing imports and zero allocations on unaliased
//   modes (`Store action: selector colour parses = 0`).
// - Single source of truth for rendered colour lookup, edit target routing
//   (`editor-store.ts`), and Guardrails / UI consumers.

import type {
  ThemeColorKey,
  ThemeColorTokens,
  ThemeMode,
  ThemeState,
} from "../types"

/** Pairings of the 8 sidebar colour keys to their synced canvas twins. */
export const SIDEBAR_SYNC_MAP = {
  sidebar: "background",
  "sidebar-foreground": "foreground",
  "sidebar-primary": "primary",
  "sidebar-primary-foreground": "primary-foreground",
  "sidebar-accent": "accent",
  "sidebar-accent-foreground": "accent-foreground",
  "sidebar-border": "border",
  "sidebar-ring": "ring",
} as const satisfies Partial<Record<ThemeColorKey, ThemeColorKey>>

/** Union of the 8 sidebar colour role keys. */
export type SidebarColorKey = keyof typeof SIDEBAR_SYNC_MAP

const SIDEBAR_SYNC_ENTRIES = Object.entries(SIDEBAR_SYNC_MAP) as Array<
  [SidebarColorKey, (typeof SIDEBAR_SYNC_MAP)[SidebarColorKey]]
>

/** Type guard for the 8 sidebar colour token keys. */
export function isSidebarColorKey(key: string): key is SidebarColorKey {
  return Object.hasOwn(SIDEBAR_SYNC_MAP, key)
}

/** Resolved effective value and authoring ownership for one colour token. */
export interface EffectiveColorResolution {
  /** Effective rendered value for `(mode, token)` (`undefined` if unset). */
  readonly value: string | undefined
  /** Mode bucket where the rendered token is authored (`"light"` or `"dark"`). */
  readonly ownerMode: ThemeMode
  /** Token key where the rendered colour is authored (e.g., `"background"` when synced). */
  readonly ownerToken: string
  /** Whether `RegionPolarity` redirects `(mode, token)` to a different token or mode. */
  readonly isAliased: boolean
}

/**
 * Resolve the effective rendered colour and its owning `(ownerMode, ownerToken)`
 * for `(mode, token)` in O(1) with zero colour parses and zero state mutation.
 */
export function resolveEffectiveColor(
  themeState: Pick<ThemeState, "color">,
  mode: ThemeMode,
  token: string
): EffectiveColorResolution {
  const polarity = themeState.color.regionPolarity
  if (polarity === "synced-sidebar" && isSidebarColorKey(token)) {
    const ownerToken = SIDEBAR_SYNC_MAP[token]
    return {
      value: themeState.color[mode][ownerToken],
      ownerMode: mode,
      ownerToken,
      isAliased: true,
    }
  }
  if (
    mode === "light" &&
    polarity === "inverted-sidebar" &&
    isSidebarColorKey(token)
  ) {
    return {
      value: themeState.color.dark[token] ?? themeState.color.light[token],
      ownerMode: "dark",
      ownerToken: token,
      isAliased: true,
    }
  }
  if (
    mode === "light" &&
    polarity === "inverted-overlays" &&
    (token === "popover" || token === "popover-foreground")
  ) {
    return {
      value: themeState.color.dark[token] ?? themeState.color.light[token],
      ownerMode: "dark",
      ownerToken: token,
      isAliased: true,
    }
  }
  return {
    value: themeState.color[mode][token],
    ownerMode: mode,
    ownerToken: token,
    isAliased: false,
  }
}

/**
 * Resolve the complete rendered colour map for `mode`, applying active
 * `RegionPolarity` aliases and light-mode inversions without mutating state.
 * Returns `themeState.color[mode]` directly when no aliasing applies.
 */
export function resolveEffectiveModeColors(
  themeState: Pick<ThemeState, "color">,
  mode: ThemeMode
): ThemeColorTokens {
  const base = themeState.color[mode]
  const polarity = themeState.color.regionPolarity

  if (polarity === "synced-sidebar") {
    const resolved: ThemeColorTokens = { ...base }
    for (const [sidebarKey, canvasKey] of SIDEBAR_SYNC_ENTRIES) {
      resolved[sidebarKey] = base[canvasKey]
    }
    return resolved
  }

  if (mode === "light" && polarity === "inverted-sidebar") {
    const dark = themeState.color.dark
    const resolved: ThemeColorTokens = { ...base }
    for (const [sidebarKey] of SIDEBAR_SYNC_ENTRIES) {
      const darkValue = dark[sidebarKey]
      if (darkValue !== undefined) {
        resolved[sidebarKey] = darkValue
      }
    }
    return resolved
  }

  if (mode === "light" && polarity === "inverted-overlays") {
    const dark = themeState.color.dark
    const resolved: ThemeColorTokens = { ...base }
    if (dark.popover !== undefined) {
      resolved.popover = dark.popover
    }
    if (dark["popover-foreground"] !== undefined) {
      resolved["popover-foreground"] = dark["popover-foreground"]
    }
    return resolved
  }

  return base
}
