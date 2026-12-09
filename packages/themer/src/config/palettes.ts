// Immutable 53-entry built-in Color Palette catalog plus runtime Host palettes.
//
// Contract:
// - Pure `config` layer module importing only `../types` and sibling config
//   data modules (ADR 0003); zero `culori`, zero DOM, zero side effects.
// - `BUILT_IN_PALETTE_IDS` is strictly append-only (53 entries: index 0
//   `"default"`, 1..7 Core Flagships, 8..49 frozen alphabetical Classic Catalog
//   tweakcn IDs, 50 `"shadcn-neutral"`, 51 `"shadcn-elevated"`, 52 `"sera"`),
//   independent of picker sort order so Share Code v`"b"` indices stay stable.
// - Host Presets register runtime palettes via `syncHostPalettes` (called by
//   `configurePresets`) without ever mutating or shifting `BUILT_IN_PALETTE_IDS`.

import type {
  AccentChroma,
  ContrastLevel,
  NeutralTint,
  PartialThemeColorDomain,
  ThemeColorTokens,
  ThemePreset,
} from "../types"
import {
  BUILT_IN_DEFAULT_PRESET_ID,
  DEFAULT_COLOR_DARK,
  DEFAULT_COLOR_LIGHT,
} from "./defaults"
import {
  CORE_FLAGSHIP_PRESET_IDS,
  flagshipThemePresets,
} from "./flagship-presets"
import {
  FROZEN_TWEAKCN_PRESET_IDS,
  tweakcnThemePresets,
} from "./tweakcn-presets"

/** Classification of a Color Palette entry for picker grouping. */
export type PaletteCategory = "host" | "flagship" | "default" | "community"

/** Read-only metadata for one registered Color Palette. */
export interface ColorPaletteMeta {
  readonly id: string
  readonly label: string
  readonly category: PaletteCategory
}

/** Resolved light/dark colour tokens and native transform baseline for a palette. */
export interface ResolvedColorPalette {
  readonly paletteId: string
  readonly light: ThemeColorTokens
  readonly dark: ThemeColorTokens
  readonly neutralTint: NeutralTint
  readonly contrastLevel: ContrastLevel
  readonly accentChroma: AccentChroma
}

/**
 * Immutable append-only list of all 53 distinct built-in Color Palette IDs:
 * - `0`: `"default"`
 * - `1..7`: 7 Core Flagships (`clean` .. `ink`)
 * - `8..49`: 42 Classic Catalog palettes (alphabetical tweakcn IDs)
 * - `50`: `"shadcn-neutral"` (shared by `nova`, `vega`, `lyra`, `mira`)
 * - `51`: `"shadcn-elevated"` (shared by `maia`, `luma`, `rhea`)
 * - `52`: `"sera"`
 */
export const BUILT_IN_PALETTE_IDS = [
  BUILT_IN_DEFAULT_PRESET_ID,
  ...CORE_FLAGSHIP_PRESET_IDS,
  ...FROZEN_TWEAKCN_PRESET_IDS,
  "shadcn-neutral",
  "shadcn-elevated",
  "sera",
] as const

/** Identifier of one of the 53 built-in Color Palettes. */
export type BuiltInPaletteId = (typeof BUILT_IN_PALETTE_IDS)[number]

interface PaletteEntry {
  readonly id: string
  readonly label: string
  readonly category: PaletteCategory
  readonly color: PartialThemeColorDomain
}

const builtInPalettes: Readonly<Record<string, PaletteEntry>> = (() => {
  const map: Record<string, PaletteEntry> = {
    [BUILT_IN_DEFAULT_PRESET_ID]: {
      id: BUILT_IN_DEFAULT_PRESET_ID,
      label: "Default",
      category: "default",
      color: {
        paletteId: BUILT_IN_DEFAULT_PRESET_ID,
        light: DEFAULT_COLOR_LIGHT,
        dark: DEFAULT_COLOR_DARK,
      },
    },
  }

  for (const id of CORE_FLAGSHIP_PRESET_IDS) {
    const preset = flagshipThemePresets[id]
    map[id] = {
      id,
      label: preset.label,
      category: "flagship",
      color: preset.color ?? {},
    }
  }

  for (const id of FROZEN_TWEAKCN_PRESET_IDS) {
    const preset = tweakcnThemePresets[id]
    map[id] = {
      id,
      label: preset.label,
      category: "community",
      color: preset.color ?? {},
    }
  }

  map["shadcn-neutral"] = {
    id: "shadcn-neutral",
    label: "shadcn Neutral",
    category: "flagship",
    color: flagshipThemePresets.nova.color ?? {},
  }
  map["shadcn-elevated"] = {
    id: "shadcn-elevated",
    label: "shadcn Elevated",
    category: "flagship",
    color: flagshipThemePresets.maia.color ?? {},
  }
  map.sera = {
    id: "sera",
    label: flagshipThemePresets.sera.label,
    category: "flagship",
    color: flagshipThemePresets.sera.color ?? {},
  }

  return map
})()

const livePalettes: Record<string, PaletteEntry> = { ...builtInPalettes }
const resolvedPaletteCache = new Map<string, ResolvedColorPalette>()
let hostPaletteIds: readonly string[] = []
let cachedPaletteIds: readonly string[] | null = null

/**
 * Synchronize runtime Host palettes from `configurePresets`. Built-in indices
 * in `BUILT_IN_PALETTE_IDS` never shift; Host-only palettes append dynamically.
 */
export function syncHostPalettes(hostPresets: readonly ThemePreset[]): void {
  for (const id of hostPaletteIds) {
    const builtIn = builtInPalettes[id]
    if (builtIn) {
      livePalettes[id] = builtIn
    } else {
      Reflect.deleteProperty(livePalettes, id)
    }
  }

  const registered: string[] = []
  const seen = new Set<string>()
  for (const preset of hostPresets) {
    const targetId = preset.color?.paletteId ?? preset.id
    if (!targetId) continue
    const isBuiltIn = Object.hasOwn(builtInPalettes, targetId)
    const hasCustomTokens =
      preset.color?.light !== undefined || preset.color?.dark !== undefined
    if (isBuiltIn && !hasCustomTokens) continue

    livePalettes[targetId] = {
      id: targetId,
      label: preset.label,
      category: isBuiltIn ? builtInPalettes[targetId]!.category : "host",
      color: preset.color ?? {},
    }
    if (!seen.has(targetId)) {
      seen.add(targetId)
      registered.push(targetId)
    }
  }

  hostPaletteIds = registered
  resolvedPaletteCache.clear()
  cachedPaletteIds = null
}

/** Whether a Color Palette ID is registered (built-in or runtime Host). */
export function hasPalette(paletteId: string): boolean {
  return Object.hasOwn(livePalettes, paletteId)
}

/** Read-only metadata for a registered Color Palette ID. */
export function getPaletteMeta(
  paletteId: string
): ColorPaletteMeta | undefined {
  if (!hasPalette(paletteId)) return undefined
  const entry = livePalettes[paletteId]
  if (!entry) return undefined
  return {
    id: entry.id,
    label: entry.label,
    category: entry.category,
  }
}

/** All registered Color Palette IDs: Host-only palettes first, then the 53 built-in IDs. */
export function getPaletteIds(): readonly string[] {
  if (cachedPaletteIds) return cachedPaletteIds
  const hostOnly = hostPaletteIds.filter(
    (id) => !Object.hasOwn(builtInPalettes, id)
  )
  cachedPaletteIds = [...hostOnly, ...BUILT_IN_PALETTE_IDS]
  return cachedPaletteIds
}

/**
 * Resolve complete light and dark 32-role colour tokens (plus any Host extras)
 * for a partial Color domain. Dark inherits light before falling back to dark
 * defaults.
 */
export function resolveColorTokens(
  partial: PartialThemeColorDomain | undefined
): { light: ThemeColorTokens; dark: ThemeColorTokens } {
  const lightPartial = partial?.light
  const darkPartial = partial?.dark
  const light: ThemeColorTokens = {
    ...DEFAULT_COLOR_LIGHT,
    ...lightPartial,
  }
  const dark: ThemeColorTokens = {
    ...DEFAULT_COLOR_DARK,
    ...lightPartial,
    ...darkPartial,
  }
  return { light, dark }
}

/**
 * Resolve a registered Color Palette by ID (unknown IDs resolve to `"default"`).
 * Result is cached per ID and shared: treat it as read-only.
 */
export function resolveColorPalette(paletteId: string): ResolvedColorPalette {
  const id = hasPalette(paletteId) ? paletteId : BUILT_IN_DEFAULT_PRESET_ID
  const cached = resolvedPaletteCache.get(id)
  if (cached) return cached

  const entry = livePalettes[id]
  const color = entry?.color
  const { light, dark } = resolveColorTokens(color)
  const resolved: ResolvedColorPalette = {
    paletteId: id,
    light,
    dark,
    neutralTint: color?.neutralTint ?? "neutral",
    contrastLevel: color?.contrastLevel ?? "standard",
    accentChroma: color?.accentChroma ?? "balanced",
  }
  resolvedPaletteCache.set(id, resolved)
  return resolved
}
