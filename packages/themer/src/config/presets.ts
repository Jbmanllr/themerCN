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
// Registry order: "default", tweakcn's catalog, then Host Presets from
// ThemerConfig.presets, which win on an id clash. Host specifics (a host's own brand preset) live in the host. The
// picker's order is not this one: getPresetIds lists "default" first, then
// sorts by label.
//
// Contract: configurePresets mutates the private `themePresets` map in place
// and clears the resolved-styles and sorted-id caches; no other code may write
// to them or read `preset.styles` directly.
//
// See: packages/themer/ARCHITECTURE.md (EditorStore)

import type { ThemePreset, ThemeStyleProps, ThemeStyles } from "../types"
import {
  BUILT_IN_DEFAULT_PRESET_ID,
  defaultLightStyles,
  defaultDarkStyles,
  deriveDarkShadowOpacity,
} from "./defaults"
import { tweakcnThemePresets } from "./tweakcn-presets"

type ThemePresetMeta = Readonly<Omit<ThemePreset, "styles">>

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
let cachedPresetIds: readonly string[] | null = null

interface PresetRegistryConfig {
  /** Host presets (ThemerConfig.presets). Host wins on an id clash. */
  presets?: readonly ThemePreset[]
  /** Host default preset id (ThemerConfig.defaultPreset). */
  defaultPreset?: string
}

/**
 * Register Host Presets and the default preset id. Idempotent for the same
 * array; a new array replaces the previous Host Presets (restoring any
 * built-in a Host Preset had shadowed). Called by ThemerProvider during
 * render so the registry is complete before any child reads it.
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
    cachedPresetIds = null
  }

  configuredDefaultPresetId =
    defaultPreset && hasPreset(defaultPreset)
      ? defaultPreset
      : BUILT_IN_DEFAULT_PRESET_ID
}

/** Whether a preset id is registered (built-in or host). */
export function hasPreset(presetId: string): boolean {
  return Object.hasOwn(themePresets, presetId)
}

/** Read-only metadata (label, description, createdAt, source) for a preset id. */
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
 * Every registered preset id: `"default"` first, then sorted by label.
 * Built once per registry configuration (cleared by `configurePresets`).
 */
export function getPresetIds(): readonly string[] {
  if (cachedPresetIds) return cachedPresetIds
  cachedPresetIds = Object.keys(themePresets).sort((a, b) => {
    if (a === BUILT_IN_DEFAULT_PRESET_ID) {
      return -1
    }
    if (b === BUILT_IN_DEFAULT_PRESET_ID) {
      return 1
    }
    return getPresetLabel(a).localeCompare(getPresetLabel(b))
  })
  return cachedPresetIds
}

export function getPresetLabel(presetId: string): string {
  return hasPreset(presetId)
    ? (themePresets[presetId]?.label ?? presetId)
    : presetId
}
