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
  ThemeColorDomain,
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

/** Ordered `[sidebarKey, canvasKey]` tuples derived from `SIDEBAR_SYNC_MAP`. */
export const SIDEBAR_SYNC_ENTRIES: readonly (readonly [
  SidebarColorKey,
  (typeof SIDEBAR_SYNC_MAP)[SidebarColorKey],
])[] = Object.entries(SIDEBAR_SYNC_MAP) as Array<
  [SidebarColorKey, (typeof SIDEBAR_SYNC_MAP)[SidebarColorKey]]
>

function nonEmptyColor(value: string | undefined): string | undefined {
  if (value === undefined) return undefined
  const trimmed = value.trim()
  return trimmed.length > 0 ? trimmed : undefined
}

/**
 * Copy non-empty canvas colour tokens onto the 8 sidebar keys so switching out
 * of `synced-sidebar` preserves the currently visible sidebar palette.
 */
export function materializeSyncedSidebarTokens(
  tokens: ThemeColorTokens
): ThemeColorTokens {
  const next: ThemeColorTokens = { ...tokens }
  for (const [sidebarKey, baseKey] of SIDEBAR_SYNC_ENTRIES) {
    const synced = nonEmptyColor(tokens[baseKey])
    if (synced !== undefined) {
      next[sidebarKey] = synced
    }
  }
  return next
}

/**
 * Unbind `regionPolarity: "synced-sidebar"` into `"matched"` while
 * materializing the 8 sidebar tokens across `light`, `dark`, and any active
 * `checkpoint` without mutating the input.
 */
export function unbindSyncedSidebar(color: ThemeColorDomain): ThemeColorDomain {
  if (color.regionPolarity !== "synced-sidebar") return color
  const light = materializeSyncedSidebarTokens(color.light)
  const dark = materializeSyncedSidebarTokens(color.dark)
  if (color.checkpoint) {
    return {
      ...color,
      light,
      dark,
      regionPolarity: "matched",
      checkpoint: {
        ...color.checkpoint,
        light: materializeSyncedSidebarTokens(color.checkpoint.light),
        dark: materializeSyncedSidebarTokens(color.checkpoint.dark),
      },
    }
  }
  const next: ThemeColorDomain = {
    ...color,
    light,
    dark,
    regionPolarity: "matched",
  }
  delete next.checkpoint
  return next
}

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
      value:
        nonEmptyColor(themeState.color[mode][ownerToken]) ??
        themeState.color[mode][token],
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
      value:
        nonEmptyColor(themeState.color.dark[token]) ??
        themeState.color.light[token],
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
      value:
        nonEmptyColor(themeState.color.dark[token]) ??
        themeState.color.light[token],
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
      const synced = nonEmptyColor(base[canvasKey])
      if (synced !== undefined) {
        resolved[sidebarKey] = synced
      }
    }
    return resolved
  }

  if (mode === "light" && polarity === "inverted-sidebar") {
    const dark = themeState.color.dark
    const resolved: ThemeColorTokens = { ...base }
    for (const [sidebarKey] of SIDEBAR_SYNC_ENTRIES) {
      const darkValue = nonEmptyColor(dark[sidebarKey])
      if (darkValue !== undefined) {
        resolved[sidebarKey] = darkValue
      }
    }
    return resolved
  }

  if (mode === "light" && polarity === "inverted-overlays") {
    const dark = themeState.color.dark
    const resolved: ThemeColorTokens = { ...base }
    const darkPopover = nonEmptyColor(dark.popover)
    if (darkPopover !== undefined) {
      resolved.popover = darkPopover
    }
    const darkPopoverFg = nonEmptyColor(dark["popover-foreground"])
    if (darkPopoverFg !== undefined) {
      resolved["popover-foreground"] = darkPopoverFg
    }
    return resolved
  }

  return base
}
