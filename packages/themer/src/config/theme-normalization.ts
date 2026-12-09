// Canonicalization and pruning helpers for v2 5-domain Theme state.
//
// Contract:
// - Pure `config` layer module importing only `../types` and `./defaults`
//   (ADR 0003); zero `culori`, zero DOM, zero runtime side effects.
// - Never mutates authored sidebar colour values (Region Polarity
//   `synced-sidebar` is derived read-only inside `utils/derive-surface.ts`).
// - Strips `undefined` own keys from every domain and sparse override map so
//   `isDeepEqual` (which compares own-key counts) stays exact.

import type {
  ComponentFamilyId,
  ComponentOverrideId,
  CustomShadowModeSpec,
  CustomShadowScale,
  PartialCustomShadowScale,
  ThemeComponentOverrides,
  ThemeFamilyOverrides,
  ThemeFinishDomain,
  ThemeFontSlots,
  ThemeFramingDomain,
  ThemeInteractionDomain,
  ThemeTypographyDomain,
} from "../types"
import { coerceFrameComposition } from "../types/design-axes"
import { FONT_SLOT_KEYS } from "../types/theme"
import {
  DEFAULT_CUSTOM_SHADOW_SCALE,
  deriveDarkShadowOpacity,
} from "./defaults"

/** Shallowly copy `obj` omitting any own keys whose value is `undefined`. */
export function omitUndefinedKeys<T extends object>(obj: T): T {
  const result: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(obj)) {
    if (value !== undefined) result[key] = value
  }
  return result as T
}

/**
 * Prune sparse `darkFonts` against light `fonts`, dropping any slot whose
 * value is `undefined` or identical to `fonts[slot]`. Returns `undefined` when
 * no slot differs from light.
 */
export function pruneDarkFonts(
  fonts: Readonly<ThemeFontSlots>,
  darkFonts: Partial<ThemeFontSlots> | undefined
): Partial<ThemeFontSlots> | undefined {
  if (!darkFonts) return undefined
  const pruned: Partial<ThemeFontSlots> = {}
  let count = 0
  for (const slot of FONT_SLOT_KEYS) {
    const value = darkFonts[slot]
    if (value !== undefined && value !== fonts[slot]) {
      pruned[slot] = value
      count++
    }
  }
  return count > 0 ? pruned : undefined
}

/** Canonicalize a Typography domain, stripping `undefined` pins and empty/redundant `darkFonts`. */
export function pruneTypographyDomain(
  domain: ThemeTypographyDomain
): ThemeTypographyDomain {
  const darkFonts = pruneDarkFonts(domain.fonts, domain.darkFonts)
  const clean = omitUndefinedKeys({ ...domain, darkFonts })
  return clean
}

/** Canonicalize a Framing domain, coercing legal 3-scale framing and stripping `undefined` pins. */
export function pruneFramingDomain(
  domain: ThemeFramingDomain
): ThemeFramingDomain {
  const coerced = coerceFrameComposition(
    domain.envelope,
    domain.header,
    domain.footer
  )
  return omitUndefinedKeys({
    ...domain,
    envelope: coerced.envelope,
    header: coerced.header,
    footer: coerced.footer,
  })
}

function pruneShadowModeSpec(
  spec: CustomShadowModeSpec,
  root: Pick<CustomShadowScale, "blur" | "spread" | "offsetX" | "offsetY">
): CustomShadowModeSpec {
  const clean: CustomShadowModeSpec = {
    color: spec.color,
    opacity: spec.opacity,
  }
  if (spec.blur !== undefined && spec.blur !== root.blur) {
    clean.blur = spec.blur
  }
  if (spec.spread !== undefined && spec.spread !== root.spread) {
    clean.spread = spec.spread
  }
  if (spec.offsetX !== undefined && spec.offsetX !== root.offsetX) {
    clean.offsetX = spec.offsetX
  }
  if (spec.offsetY !== undefined && spec.offsetY !== root.offsetY) {
    clean.offsetY = spec.offsetY
  }
  return clean
}

/**
 * Resolve a partial custom shadow scale into a complete canonical
 * `CustomShadowScale`, deriving omitted dark `shadow-opacity` via Law 4
 * (`deriveDarkShadowOpacity`) and omitting redundant per-mode geometry keys.
 * Returns `undefined` when `partial` is `undefined`.
 */
export function resolveCustomShadowScale(
  partial: PartialCustomShadowScale | undefined
): CustomShadowScale | undefined {
  if (!partial) return undefined
  const blur = partial.blur ?? DEFAULT_CUSTOM_SHADOW_SCALE.blur
  const spread = partial.spread ?? DEFAULT_CUSTOM_SHADOW_SCALE.spread
  const offsetX = partial.offsetX ?? DEFAULT_CUSTOM_SHADOW_SCALE.offsetX
  const offsetY = partial.offsetY ?? DEFAULT_CUSTOM_SHADOW_SCALE.offsetY
  const root = { blur, spread, offsetX, offsetY }

  const lightColor =
    partial.light?.color ?? DEFAULT_CUSTOM_SHADOW_SCALE.light.color
  const lightOpacity =
    partial.light?.opacity ?? DEFAULT_CUSTOM_SHADOW_SCALE.light.opacity
  const darkColor =
    partial.dark?.color ??
    partial.light?.color ??
    DEFAULT_CUSTOM_SHADOW_SCALE.dark.color
  const darkOpacity =
    partial.dark?.opacity !== undefined
      ? partial.dark.opacity
      : partial.light?.opacity !== undefined
        ? deriveDarkShadowOpacity(partial.light.opacity)
        : DEFAULT_CUSTOM_SHADOW_SCALE.dark.opacity

  return {
    ...root,
    light: pruneShadowModeSpec(
      {
        color: lightColor,
        opacity: lightOpacity,
        blur: partial.light?.blur,
        spread: partial.light?.spread,
        offsetX: partial.light?.offsetX,
        offsetY: partial.light?.offsetY,
      },
      root
    ),
    dark: pruneShadowModeSpec(
      {
        color: darkColor,
        opacity: darkOpacity,
        blur: partial.dark?.blur,
        spread: partial.dark?.spread,
        offsetX: partial.dark?.offsetX,
        offsetY: partial.dark?.offsetY,
      },
      root
    ),
  }
}

/** Canonicalize a Finish domain, pruning redundant shadow overrides and `undefined` pins. */
export function pruneFinishDomain(
  domain: ThemeFinishDomain
): ThemeFinishDomain {
  const shadows = domain.shadows
    ? {
        blur: domain.shadows.blur,
        spread: domain.shadows.spread,
        offsetX: domain.shadows.offsetX,
        offsetY: domain.shadows.offsetY,
        light: pruneShadowModeSpec(domain.shadows.light, domain.shadows),
        dark: pruneShadowModeSpec(domain.shadows.dark, domain.shadows),
      }
    : undefined
  return omitUndefinedKeys({ ...domain, shadows })
}

/** Canonicalize an Interaction domain, stripping `undefined` pins. */
export function pruneInteractionDomain(
  domain: ThemeInteractionDomain
): ThemeInteractionDomain {
  return omitUndefinedKeys(domain)
}

function normalizeOverrideValue(value: unknown): unknown {
  if (value === undefined) return undefined
  if (typeof value === "string") return value
  if (typeof value === "object" && value !== null && !Array.isArray(value)) {
    const record = value as Record<string, unknown>
    const clean: { light?: string; dark?: string } = {}
    if (typeof record.light === "string") clean.light = record.light
    if (typeof record.dark === "string") clean.dark = record.dark
    if (clean.light === undefined && clean.dark === undefined) return undefined
    return clean
  }
  return value
}

/**
 * Return a canonical sparse copy of Family Overrides with `undefined` values,
 * empty `ModeScopedValue` records, and empty family objects stripped so `{}`
 * compares cleanly with `isDeepEqual`.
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
    for (const [key, rawValue] of Object.entries(overrides)) {
      const value = normalizeOverrideValue(rawValue)
      if (value !== undefined) cleanFamily[key] = value
    }
    if (Object.keys(cleanFamily).length > 0) {
      pruned[family] = cleanFamily
    }
  }
  return pruned as ThemeFamilyOverrides
}

/**
 * Return a canonical sparse copy of Tier 3 Component Overrides with `undefined`
 * values, empty `ModeScopedValue` records, and empty component objects stripped.
 */
export function pruneComponentOverrides(
  componentOverrides: ThemeComponentOverrides | undefined
): ThemeComponentOverrides {
  if (!componentOverrides) return {}
  const pruned: Record<string, Record<string, unknown>> = {}
  for (const [componentId, overrides] of Object.entries(componentOverrides) as [
    ComponentOverrideId,
    Record<string, unknown> | undefined,
  ][]) {
    if (!overrides) continue
    const cleanComponent: Record<string, unknown> = {}
    for (const [key, rawValue] of Object.entries(overrides)) {
      const value = normalizeOverrideValue(rawValue)
      if (value !== undefined) cleanComponent[key] = value
    }
    if (Object.keys(cleanComponent).length > 0) {
      pruned[componentId] = cleanComponent
    }
  }
  return pruned as ThemeComponentOverrides
}
