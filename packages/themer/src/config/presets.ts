// Adapted from tweakcn (Apache-2.0, github.com/jnsahaj/tweakcn @ a3b47b37); modified for themercn.
//
// The Preset registry and its single 5-domain resolution rule. Every reader of
// a Preset's tokens goes through `resolvePreset`, which resolves sparse
// 5-domain Preset declarations over built-in defaults (dark colours inherit
// light values before falling back to dark defaults; omitted `font-heading`
// falls back to the Preset's resolved `font-serif`; sparse `darkFonts` keeps
// only slots differing from light; `finish.shadows` resolves Law 4 dark shadow
// opacity while staying omitted when the Preset declares no custom shadows;
// Region Polarity `synced-sidebar` NEVER copies/mutates authored sidebar colours).
//
// Registry order: 15 Flagship Presets (7 curated + 8 shadcn/ui styles),
// "default", tweakcn's 42-preset catalog, then Host Presets from
// `ThemerConfig.presets`, which win on an id clash (replacing a built-in in its
// existing group slot).
//
// See: packages/themer/ARCHITECTURE.md (EditorStore)

import type {
  ThemeColorDomain,
  ThemeComparable,
  ThemeDomain,
  ThemeFinishDomain,
  ThemeFontSlots,
  ThemeFramingDomain,
  ThemeInteractionDomain,
  ThemePreset,
  ThemeTypographyDomain,
} from "../types"
import { THEME_DOMAINS } from "../types/design-axes"
import {
  BUILT_IN_DEFAULT_PRESET_ID,
  DEFAULT_COLOR_DOMAIN,
  DEFAULT_FINISH_DOMAIN,
  DEFAULT_FONT_SLOTS,
  DEFAULT_FRAMING_DOMAIN,
  DEFAULT_INTERACTION_DOMAIN,
  DEFAULT_TYPOGRAPHY_DOMAIN,
  defaultHSLAdjustments,
} from "./defaults"
import {
  FLAGSHIP_PRESET_IDS,
  flagshipThemePresets,
  type FlagshipPresetId,
} from "./flagship-presets"
import {
  hasBuiltInPalette,
  hasPalette,
  resolveBuiltInColorPalette,
  resolveColorPalette,
  resolveColorTokens,
  syncHostPalettes,
} from "./palettes"
import {
  pruneComponentOverrides,
  pruneDarkFonts,
  pruneFamilyOverrides,
  pruneFinishDomain,
  pruneFramingDomain,
  pruneInteractionDomain,
  pruneTypographyDomain,
  resolveCustomShadowScale,
} from "./theme-normalization"
import { tweakcnThemePresets } from "./tweakcn-presets"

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
  Pick<ThemePreset, "id" | "label" | "description" | "createdAt" | "source"> & {
    category: PresetCategory
  }
>

/** The registry's "default" preset: neutral v2 5-domain baseline. */
const tweakcnDefaultThemePreset: ThemePreset = {
  id: BUILT_IN_DEFAULT_PRESET_ID,
  label: "Default",
  description: "The default theme",
  source: "BUILT_IN",
  color: {
    paletteId: BUILT_IN_DEFAULT_PRESET_ID,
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
 * so callers cannot mutate it or read unresolved domain partials directly.
 */
const themePresets: Record<string, ThemePreset> = {
  ...builtInThemePresets,
}

const NO_HOST_PRESETS: readonly ThemePreset[] = []
let registeredHostPresets: readonly ThemePreset[] = NO_HOST_PRESETS
let configuredDefaultPresetId: string = BUILT_IN_DEFAULT_PRESET_ID
const resolvedPresetCache = new Map<string, ThemeComparable>()
const resolvedBuiltInPresetCache = new Map<string, ThemeComparable>()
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
 * `(presets, defaultPreset)` pair; a new array replaces previous Host Presets
 * (restoring any built-in shadowed by Host Presets) and syncs runtime Host
 * Color Palettes without shifting the 53 built-in palette indices.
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
    syncHostPalettes(presets)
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

/** Whether the id names one of the 15 built-in Flagship Presets. */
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
 * The host's default preset id (`ThemerConfig.defaultPreset` when registered,
 * otherwise `"default"`).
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

function resolveColorDomain(
  presetId: string,
  preset: ThemePreset | undefined,
  useBuiltInPalettes = false
): Omit<ThemeColorDomain, "checkpoint"> {
  const partial = preset?.color
  const rawPaletteId =
    partial?.paletteId !== undefined ? partial.paletteId : presetId
  const hasCustomTokens =
    partial?.light !== undefined || partial?.dark !== undefined

  let paletteId: string | null = rawPaletteId
  let tokens: {
    light: ThemeColorDomain["light"]
    dark: ThemeColorDomain["dark"]
  }

  const isHostPreset =
    preset !== undefined && preset !== builtInThemePresets[presetId]

  if (!hasCustomTokens && rawPaletteId !== null) {
    const resolvedBase = useBuiltInPalettes
      ? hasBuiltInPalette(rawPaletteId)
        ? resolveBuiltInColorPalette(rawPaletteId)
        : undefined
      : hasPalette(rawPaletteId)
        ? resolveColorPalette(rawPaletteId)
        : undefined
    tokens = resolvedBase ?? resolveColorTokens(partial)
  } else if (
    isHostPreset &&
    hasCustomTokens &&
    rawPaletteId !== null &&
    rawPaletteId !== presetId
  ) {
    const base = hasBuiltInPalette(rawPaletteId)
      ? resolveBuiltInColorPalette(rawPaletteId)
      : !useBuiltInPalettes && hasPalette(rawPaletteId)
        ? resolveColorPalette(rawPaletteId)
        : undefined
    tokens = resolveColorTokens(partial, base)
    paletteId = presetId
  } else {
    tokens = resolveColorTokens(partial)
  }

  return {
    paletteId,
    light: tokens.light,
    dark: tokens.dark,
    neutralTint: partial?.neutralTint ?? DEFAULT_COLOR_DOMAIN.neutralTint,
    contrastLevel: partial?.contrastLevel ?? DEFAULT_COLOR_DOMAIN.contrastLevel,
    accentChroma: partial?.accentChroma ?? DEFAULT_COLOR_DOMAIN.accentChroma,
    regionPolarity:
      partial?.regionPolarity ?? DEFAULT_COLOR_DOMAIN.regionPolarity,
    hslAdjustments: defaultHSLAdjustments,
  }
}

function resolveTypographyDomain(
  preset: ThemePreset | undefined
): ThemeTypographyDomain {
  const partial = preset?.typography
  const declaredFonts = partial?.fonts
  const declaredDarkFonts = partial?.darkFonts

  const sans = declaredFonts?.sans ?? DEFAULT_FONT_SLOTS.sans
  const serif = declaredFonts?.serif ?? DEFAULT_FONT_SLOTS.serif
  const mono = declaredFonts?.mono ?? DEFAULT_FONT_SLOTS.mono
  // A preset omitting `heading` inherits its resolved `serif` (tweakcn presets
  // declare no separate heading slot).
  const heading = declaredFonts?.heading ?? serif

  const fonts: ThemeFontSlots = { sans, heading, serif, mono }

  let rawDarkFonts: Partial<ThemeFontSlots> | undefined
  if (declaredDarkFonts) {
    rawDarkFonts = { ...declaredDarkFonts }
    if (
      declaredFonts?.heading === undefined &&
      declaredDarkFonts.heading === undefined &&
      declaredDarkFonts.serif !== undefined
    ) {
      rawDarkFonts.heading = declaredDarkFonts.serif
    }
  }

  return pruneTypographyDomain({
    pairing: partial?.pairing ?? DEFAULT_TYPOGRAPHY_DOMAIN.pairing,
    fonts,
    darkFonts: pruneDarkFonts(fonts, rawDarkFonts),
    opticalTracking:
      partial?.opticalTracking ?? DEFAULT_TYPOGRAPHY_DOMAIN.opticalTracking,
    letterSpacing:
      partial?.letterSpacing ?? DEFAULT_TYPOGRAPHY_DOMAIN.letterSpacing,
    typeScale: partial?.typeScale,
    headingWeight: partial?.headingWeight,
    iconStroke: partial?.iconStroke,
  })
}

function resolveFramingDomain(
  preset: ThemePreset | undefined
): ThemeFramingDomain {
  const partial = preset?.framing
  return pruneFramingDomain({
    ...DEFAULT_FRAMING_DOMAIN,
    ...partial,
  })
}

function resolveFinishDomain(
  preset: ThemePreset | undefined
): ThemeFinishDomain {
  const partial = preset?.finish
  const { shadows: partialShadows, ...rest } = partial ?? {}
  const shadows = resolveCustomShadowScale(partialShadows)
  return pruneFinishDomain({
    ...DEFAULT_FINISH_DOMAIN,
    ...rest,
    shadows,
  })
}

function resolveInteractionDomain(
  preset: ThemePreset | undefined
): ThemeInteractionDomain {
  const partial = preset?.interaction
  return pruneInteractionDomain({
    ...DEFAULT_INTERACTION_DOMAIN,
    ...partial,
  })
}

function buildResolvedPreset(
  id: string,
  preset: ThemePreset | undefined,
  useBuiltInPalettes: boolean
): ThemeComparable {
  return {
    color: resolveColorDomain(id, preset, useBuiltInPalettes),
    typography: resolveTypographyDomain(preset),
    framing: resolveFramingDomain(preset),
    finish: resolveFinishDomain(preset),
    interaction: resolveInteractionDomain(preset),
    familyOverrides: pruneFamilyOverrides(preset?.familyOverrides),
    componentOverrides: pruneComponentOverrides(preset?.componentOverrides),
  }
}

/**
 * Full 5-domain resolved Preset snapshot (`color`, `typography`, `framing`,
 * `finish`, `interaction`, `familyOverrides`, `componentOverrides`), cached
 * per id and invalidated by `configurePresets`. Unknown ids resolve to
 * `"default"`. Never mutates authored sidebar colours (`synced-sidebar` is
 * derived read-only in `deriveSurfaceProperties`).
 */
export function resolvePreset(presetId: string): ThemeComparable {
  const id = hasPreset(presetId) ? presetId : BUILT_IN_DEFAULT_PRESET_ID
  const cached = resolvedPresetCache.get(id)
  if (cached) return cached

  const resolved = buildResolvedPreset(id, themePresets[id], false)
  resolvedPresetCache.set(id, resolved)
  return resolved
}

/**
 * Immutable stock 5-domain resolved built-in Preset snapshot, unaffected by
 * runtime Host `configurePresets` overrides (unknown ids resolve to stock
 * `"default"`). Used as the portable wire baseline by Share Code v`"b"`.
 */
export function resolveBuiltInPreset(presetId: string): ThemeComparable {
  const id = Object.hasOwn(builtInThemePresets, presetId)
    ? presetId
    : BUILT_IN_DEFAULT_PRESET_ID
  const cached = resolvedBuiltInPresetCache.get(id)
  if (cached) return cached

  const resolved = buildResolvedPreset(id, builtInThemePresets[id], true)
  resolvedBuiltInPresetCache.set(id, resolved)
  return resolved
}

/**
 * Ordered Preset picker sections:
 * 1. `App Presets` (omitted when empty; Host-only presets in Host array order,
 *    promoting configured `defaultPreset` to index 0 when it belongs here)
 * 2. `Flagship` (15 built-in Flagship Presets in curated order)
 * 3. `Classic Catalog` (`default` followed by 42 `tweakcn` presets sorted by label)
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
 * (`App Presets` -> `Flagship` -> `Classic Catalog`).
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

/**
 * Strip entries in `appliedMix` that match the anchored `presetId` (or its
 * default Color Palette id when the Color domain is back on that palette),
 * returning `undefined` when no domain remains remixed.
 */
export function collapseAppliedMix(
  mix: Partial<Record<ThemeDomain, string>> | undefined,
  presetId: string | null,
  colorPaletteId: string | null
): Partial<Record<ThemeDomain, string>> | undefined {
  if (!mix) return undefined
  const expectedPaletteId =
    presetId !== null && hasPreset(presetId)
      ? resolvePreset(presetId).color.paletteId
      : null
  const cleaned: Partial<Record<ThemeDomain, string>> = {}
  let size = 0
  for (const domain of THEME_DOMAINS) {
    const source = mix[domain]
    if (!source) continue
    if (presetId !== null) {
      if (domain === "color") {
        if (
          source === presetId ||
          (expectedPaletteId !== null &&
            source === expectedPaletteId &&
            colorPaletteId === expectedPaletteId)
        ) {
          continue
        }
      } else if (source === presetId) {
        continue
      }
    }
    cleaned[domain] = source
    size += 1
  }
  return size > 0 ? cleaned : undefined
}
