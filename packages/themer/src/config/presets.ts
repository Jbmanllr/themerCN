// Adapted from tweakcn (Apache-2.0, github.com/jnsahaj/tweakcn @ a3b47b37); modified for themercn.
//
// The preset registry and its single resolution rule. Every reader of a
// preset's colours (applying, resetting, the "unsaved" indicator, the picker
// swatches) goes through resolvePresetStyles, tweakcn's
// mergePresetWithDefaults (utils/theme-preset-helper.ts): a preset only lists
// the keys it changes, and dark inherits the preset's light values before
// its own dark ones. Reading `preset.styles` directly shows stale or default
// dark colours for presets that only define light.
//
// Registry order: the 7 Flagship Presets, "default", tweakcn's 42-preset
// catalog, then Host Presets from ThemerConfig.presets, which win on an id
// clash (and replace a built-in in its existing group slot). Picker groups
// follow `getPresetGroups()`: (1) App Presets (Host-only, omitted when empty,
// promoting configured `defaultPreset` to index 0), (2) Flagship (7 in
// curated order), and (3) Classic Catalog (`default` + 42 tweakcn sorted by
// label). `getPresetIds()` returns the exact concatenation of those groups.
//
// Contract: configurePresets mutates the private `themePresets` map in place
// and clears the resolved-styles, preset-group, and ordered-id caches whenever
// Host Presets or `defaultPreset` changes; no other code may write to them or
// read `preset.styles` directly.
//
// See: packages/themer/ARCHITECTURE.md (EditorStore)

import type {
  ComponentFamilyId,
  ThemeColorKey,
  ThemeComparable,
  ThemeExpertOverrides,
  ThemeFamilyOverrides,
  ThemeModeStyles,
  ThemePreset,
  ThemeStyleProps,
  ThemeStyles,
} from "../types"
import { DEFAULT_DESIGN_AXES } from "../types/design-axes"
import {
  BUILT_IN_DEFAULT_PRESET_ID,
  defaultLightStyles,
  defaultDarkStyles,
  deriveDarkShadowOpacity,
} from "./defaults"
import {
  FLAGSHIP_PRESET_IDS,
  flagshipThemePresets,
  type FlagshipPresetId,
} from "./flagship-presets"
import { tweakcnThemePresets } from "./tweakcn-presets"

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

/** Classification of a registered Preset for picker grouping and badges. */
export type PresetCategory = "host" | "flagship" | "default" | "community"

/** Identifier of one of the three PresetSelect sections. */
export type PresetGroupId = "host" | "flagship" | "catalog"

/** One display section of the Preset picker. */
export interface PresetGroup {
  readonly id: PresetGroupId
  readonly label: string
  readonly presetIds: readonly string[]
}

type ThemePresetMeta = Readonly<
  Omit<ThemePreset, "styles"> & { category: PresetCategory }
>

/** The registry's "default" preset: tweakcn's default theme (defaults.ts). */
const tweakcnDefaultThemePreset: ThemePreset = {
  id: BUILT_IN_DEFAULT_PRESET_ID,
  label: "Default",
  description: "The default tweakcn theme",
  source: "BUILT_IN",
  styles: {
    light: defaultLightStyles,
    dark: defaultDarkStyles,
  },
}

const tweakcnThemePresetsWithIds = Object.fromEntries(
  Object.entries(tweakcnThemePresets).map(([id, preset]) => {
    const themePreset = preset as typeof preset &
      Partial<Pick<ThemePreset, "label" | "source">>

    return [
      id,
      {
        id,
        source: themePreset.source ?? "BUILT_IN",
        ...themePreset,
        label: themePreset.label ?? id,
      },
    ]
  })
) as Record<string, ThemePreset>

const builtInThemePresets: Readonly<Record<string, ThemePreset>> = {
  ...flagshipThemePresets,
  [BUILT_IN_DEFAULT_PRESET_ID]: tweakcnDefaultThemePreset,
  ...tweakcnThemePresetsWithIds,
}

/**
 * Live preset registry: built-ins plus registered Host Presets. Module-private
 * so callers cannot mutate it or read unresolved `preset.styles` directly.
 */
const themePresets: Record<string, ThemePreset> = {
  ...builtInThemePresets,
}

const NO_HOST_PRESETS: readonly ThemePreset[] = []
let registeredHostPresets: readonly ThemePreset[] = NO_HOST_PRESETS
let configuredDefaultPresetId: string = BUILT_IN_DEFAULT_PRESET_ID
const resolvedStylesCache = new Map<string, ThemeStyles>()
const resolvedPresetCache = new Map<string, ThemeComparable>()
let cachedPresetIds: readonly string[] | null = null
let cachedPresetGroups: readonly PresetGroup[] | null = null

interface PresetRegistryConfig {
  /** Host presets (ThemerConfig.presets). Host wins on an id clash. */
  presets?: readonly ThemePreset[]
  /** Host default preset id (ThemerConfig.defaultPreset). */
  defaultPreset?: string
}

/**
 * Register Host Presets and the default preset id. Idempotent for the same
 * `(presets, defaultPreset)` pair; a new array replaces the previous Host
 * Presets (restoring any built-in a Host Preset had shadowed), and changing
 * `defaultPreset` alone invalidates cached IDs and group partitions so
 * `App Presets` promotes the new default to index 0. Called by ThemerProvider
 * during render so the registry is complete before any child reads it.
 */
export function configurePresets({
  presets = NO_HOST_PRESETS,
  defaultPreset,
}: PresetRegistryConfig): void {
  if (presets !== registeredHostPresets) {
    for (const preset of registeredHostPresets) {
      const builtIn = builtInThemePresets[preset.id]
      if (builtIn) {
        themePresets[preset.id] = builtIn
      } else {
        Reflect.deleteProperty(themePresets, preset.id)
      }
    }
    for (const preset of presets) {
      themePresets[preset.id] = preset
    }
    registeredHostPresets = presets
    resolvedStylesCache.clear()
    resolvedPresetCache.clear()
    cachedPresetIds = null
    cachedPresetGroups = null
  }

  const nextDefaultPresetId =
    defaultPreset && hasPreset(defaultPreset)
      ? defaultPreset
      : BUILT_IN_DEFAULT_PRESET_ID

  if (nextDefaultPresetId !== configuredDefaultPresetId) {
    configuredDefaultPresetId = nextDefaultPresetId
    cachedPresetIds = null
    cachedPresetGroups = null
  }
}

/** Whether a preset id is registered (built-in or host). */
export function hasPreset(presetId: string): boolean {
  return Object.hasOwn(themePresets, presetId)
}

/** Whether the id names one of the 7 built-in Flagship Presets. */
export function isFlagshipPreset(
  presetId: string
): presetId is FlagshipPresetId {
  return Object.hasOwn(flagshipThemePresets, presetId)
}

function getPresetCategory(presetId: string): PresetCategory {
  if (isFlagshipPreset(presetId)) return "flagship"
  if (presetId === BUILT_IN_DEFAULT_PRESET_ID) return "default"
  if (isTweakcnPreset(presetId)) return "community"
  return "host"
}

/** Read-only metadata (label, description, createdAt, source, category) for a preset id. */
export function getPresetMeta(presetId: string): ThemePresetMeta | undefined {
  if (!hasPreset(presetId)) return undefined
  const preset = themePresets[presetId]
  if (!preset) return undefined
  return {
    id: preset.id,
    label: preset.label,
    description: preset.description,
    createdAt: preset.createdAt,
    source: preset.source,
    category: getPresetCategory(presetId),
  }
}

/**
 * The host's default preset id (ThemerConfig.defaultPreset when registered,
 * otherwise "default").
 */
export function getDefaultPresetId(): string {
  return configuredDefaultPresetId
}

/**
 * Whether the id names a theme from tweakcn's catalog, so tweakcn's registry
 * (`tweakcn.com/r/themes/<id>.json`) has it. Host presets are not there.
 */
export function isTweakcnPreset(presetId: string): boolean {
  return Object.hasOwn(tweakcnThemePresets, presetId)
}

function resolveModeHeading(
  resolved: ThemeStyleProps,
  ...declared: (Partial<ThemeStyleProps> | undefined)[]
): ThemeStyleProps {
  // A preset without a heading font uses its own serif for headings, not
  // the default heading stack (tweakcn presets have no heading slot).
  const declaresHeading = declared.some(
    (styles) => styles?.["font-heading"] !== undefined
  )
  return declaresHeading
    ? resolved
    : { ...resolved, "font-heading": resolved["font-serif"] }
}

/**
 * Full light and dark styles for a preset: defaults, then the preset's light
 * values, then (for dark) its dark values on top of its light ones, as
 * tweakcn's mergePresetWithDefaults. When neither the mode's own values nor
 * (for dark) the preset's light values declare `font-heading`, the mode's
 * resolved `font-serif` is its heading font (a themercn addition; tweakcn presets
 * have no heading slot). Unknown ids resolve to "default". The result is
 * cached per id and shared: treat it as read-only.
 */
export function resolvePresetStyles(presetId: string): ThemeStyles {
  const id = hasPreset(presetId) ? presetId : BUILT_IN_DEFAULT_PRESET_ID
  const cached = resolvedStylesCache.get(id)
  if (cached) return cached

  const presetStyles = themePresets[id]?.styles
  const light = presetStyles?.light
  const dark = presetStyles?.dark

  const darkShadowOpacity =
    dark?.["shadow-opacity"] !== undefined
      ? dark["shadow-opacity"]
      : light?.["shadow-opacity"] !== undefined
        ? deriveDarkShadowOpacity(light["shadow-opacity"])
        : defaultDarkStyles["shadow-opacity"]

  const resolved: ThemeStyles = {
    light: resolveModeHeading({ ...defaultLightStyles, ...light }, light),
    dark: resolveModeHeading(
      {
        ...defaultDarkStyles,
        ...light,
        ...dark,
        "shadow-opacity": darkShadowOpacity,
      },
      light,
      dark
    ),
  }
  resolvedStylesCache.set(id, resolved)
  return resolved
}

/**
 * Full 3-layer resolved Preset snapshot (`styles`, `axes`, `overrides`,
 * `familyOverrides`), cached per id and invalidated by `configurePresets`.
 * Legacy Presets omitting `axes`, `overrides`, or `familyOverrides` resolve
 * to `DEFAULT_DESIGN_AXES` and empty sparse override maps. When a Preset sets
 * `overrides.regionPolarity: "synced-sidebar"`, its resolved `styles` carry
 * synced sidebar tokens.
 */
export function resolvePreset(presetId: string): ThemeComparable {
  const id = hasPreset(presetId) ? presetId : BUILT_IN_DEFAULT_PRESET_ID
  const cached = resolvedPresetCache.get(id)
  if (cached) return cached

  const preset = themePresets[id]
  const axes = preset?.axes
    ? { ...DEFAULT_DESIGN_AXES, ...preset.axes }
    : { ...DEFAULT_DESIGN_AXES }
  const overrides = pruneExpertOverrides(preset?.overrides)
  const familyOverrides = pruneFamilyOverrides(preset?.familyOverrides)
  const baseStyles = resolvePresetStyles(id)
  const styles =
    overrides.regionPolarity === "synced-sidebar"
      ? applySidebarSync(baseStyles)
      : baseStyles

  const resolved: ThemeComparable = {
    styles,
    axes,
    overrides,
    familyOverrides,
  }
  resolvedPresetCache.set(id, resolved)
  return resolved
}

/**
 * Ordered Preset picker sections:
 * 1. `App Presets` (omitted when empty; Host-only presets in Host array order,
 *    promoting configured `defaultPreset` to index 0 when it belongs here)
 * 2. `Flagship` (7 built-in Flagship Presets in curated order `clean` -> `ink`)
 * 3. `Classic Catalog` (`default` followed by 42 `tweakcn` presets sorted by label)
 *
 * Built once per `(presets, defaultPreset)` configuration (cleared by
 * `configurePresets`).
 */
export function getPresetGroups(): readonly PresetGroup[] {
  if (cachedPresetGroups) return cachedPresetGroups

  const hostOnlySet = new Set<string>()
  for (const preset of registeredHostPresets) {
    if (!Object.hasOwn(builtInThemePresets, preset.id)) {
      hostOnlySet.add(preset.id)
    }
  }
  const hostIds = [...hostOnlySet]
  const defaultHostIndex = hostIds.indexOf(configuredDefaultPresetId)
  if (defaultHostIndex > 0) {
    hostIds.splice(defaultHostIndex, 1)
    hostIds.unshift(configuredDefaultPresetId)
  }

  const tweakcnIds = Object.keys(tweakcnThemePresets).sort((a, b) =>
    getPresetLabel(a).localeCompare(getPresetLabel(b))
  )

  const groups: PresetGroup[] = []
  if (hostIds.length > 0) {
    groups.push({ id: "host", label: "App Presets", presetIds: hostIds })
  }
  groups.push({
    id: "flagship",
    label: "Flagship",
    presetIds: FLAGSHIP_PRESET_IDS,
  })
  groups.push({
    id: "catalog",
    label: "Classic Catalog",
    presetIds: [BUILT_IN_DEFAULT_PRESET_ID, ...tweakcnIds],
  })

  cachedPresetGroups = groups
  return cachedPresetGroups
}

/**
 * Every registered preset id in exact picker group order
 * (`App Presets` -> `Flagship` -> `Classic Catalog`). Built once per
 * `(presets, defaultPreset)` configuration (cleared by `configurePresets`).
 */
export function getPresetIds(): readonly string[] {
  if (cachedPresetIds) return cachedPresetIds
  cachedPresetIds = getPresetGroups().flatMap((group) => group.presetIds)
  return cachedPresetIds
}

export function getPresetLabel(presetId: string): string {
  return hasPreset(presetId)
    ? (themePresets[presetId]?.label ?? presetId)
    : presetId
}
