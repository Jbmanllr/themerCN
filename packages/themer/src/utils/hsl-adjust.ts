// HSL adjustment maths for the "HSL Adjustments" control: shift every theme
// colour's hue and scale its saturation and lightness, from a base (the
// checkpoint), in both modes. Never touches shadow tokens (`finish.shadows`).
// Host extra colours are adjusted when the caller passes their keys and the
// theme sets them; an unset extra stays unset.
//
// Contract: callers pass the base colour tokens (the checkpoint taken before
// the first adjustment), never already adjusted ones, or each call compounds
// the last; at the neutral adjustment the result equals the base.
//
// See: packages/themer/ARCHITECTURE.md ("HSL Adjustments").

import { THEME_COLOR_KEYS } from "../types/theme"
import type { HSLAdjustments, ThemeColorTokens } from "../types"
import { adjustColorByHsl } from "./color-converter"

/** Pair of light and dark colour token maps operated on by colour transforms. */
export interface ColorTokenPair {
  readonly light: ThemeColorTokens
  readonly dark: ThemeColorTokens
}

export const hslPresets = [
  {
    label: "Hue (-120°)",
    hueShift: -120,
    saturationScale: 1,
    lightnessScale: 1,
  },
  { label: "Hue (-60°)", hueShift: -60, saturationScale: 1, lightnessScale: 1 },
  { label: "Hue (+60°)", hueShift: 60, saturationScale: 1, lightnessScale: 1 },
  {
    label: "Hue (+120°)",
    hueShift: 120,
    saturationScale: 1,
    lightnessScale: 1,
  },
  { label: "Hue Invert", hueShift: 180, saturationScale: 1, lightnessScale: 1 },

  { label: "Grayscale", hueShift: 0, saturationScale: 0, lightnessScale: 1 },
  { label: "Muted", hueShift: 0, saturationScale: 0.6, lightnessScale: 1 },
  { label: "Vibrant", hueShift: 0, saturationScale: 1.4, lightnessScale: 1 },

  { label: "Dimmer", hueShift: 0, saturationScale: 1, lightnessScale: 0.8 },
  { label: "Brighter", hueShift: 0, saturationScale: 1, lightnessScale: 1.2 },

  {
    label: "Warm Muted",
    hueShift: 30,
    saturationScale: 0.5,
    lightnessScale: 0.95,
  },
  {
    label: "Cool Vivid",
    hueShift: -20,
    saturationScale: 1.2,
    lightnessScale: 1.05,
  },
  { label: "Pastel", hueShift: 20, saturationScale: 0.7, lightnessScale: 1.1 },
  {
    label: "Vintage",
    hueShift: -10,
    saturationScale: 0.75,
    lightnessScale: 0.95,
  },
  { label: "Neon", hueShift: 60, saturationScale: 1.5, lightnessScale: 1.1 },
] as const

export function isIdentityHslAdjustment(adjustments: HSLAdjustments): boolean {
  return (
    adjustments.hueShift === 0 &&
    adjustments.saturationScale === 1 &&
    adjustments.lightnessScale === 1
  )
}

/**
 * One colour adjusted. The neutral adjustment, or an empty value, returns it
 * untouched.
 */
export function adjustColor(
  color: string,
  adjustments: HSLAdjustments
): string {
  if (!color || isIdentityHslAdjustment(adjustments)) return color
  return adjustColorByHsl(
    color,
    adjustments.hueShift,
    adjustments.saturationScale,
    adjustments.lightnessScale
  )
}

function adjustMode(
  tokens: ThemeColorTokens,
  adjustments: HSLAdjustments,
  extraColorKeys: readonly string[]
): ThemeColorTokens {
  const next: ThemeColorTokens = { ...tokens }
  for (const key of THEME_COLOR_KEYS) {
    const value = tokens[key]
    if (value) next[key] = adjustColor(value, adjustments)
  }
  for (const key of extraColorKeys) {
    const value = tokens[key]
    if (value) next[key] = adjustColor(value, adjustments)
  }
  return next
}

/**
 * Apply an HSL adjustment to every built-in colour role of both modes, plus
 * registered Host extra colours that are set. Never touches shadow tokens.
 */
export function adjustThemeColors(
  base: ColorTokenPair,
  adjustments: HSLAdjustments,
  extraColorKeys: readonly string[] = []
): { light: ThemeColorTokens; dark: ThemeColorTokens } {
  return {
    light: adjustMode(base.light, adjustments, extraColorKeys),
    dark: adjustMode(base.dark, adjustments, extraColorKeys),
  }
}
