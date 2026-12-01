// HSL adjustment maths for the "HSL Adjustments" control: shift every theme
// colour's hue and scale its saturation and lightness, from a base (the
// checkpoint), in both modes. Pure so the control's debounced updater stays
// trivial and the rules are testable. Host extra colours are adjusted when
// the caller passes their keys and the theme sets them; an unset extra stays
// unset (the host's CSS value is not the editor's to adjust).
//
// Contract: callers pass the base styles (the checkpoint taken before the first
// adjustment), never already adjusted ones, or each call compounds the last;
// at the neutral adjustment the result equals the base.
//
// See: packages/themer/ARCHITECTURE.md ("HSL Adjustments").

import { COLOR_STYLE_KEYS } from "../types/theme"
import type { HSLAdjustments, ThemeModeStyles, ThemeStyles } from "../types"
import { adjustColorByHsl } from "./color-converter"

/** The quick-pick presets of the HSL adjustment controls. */
export const hslPresets = [
  // Hue adjustments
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

  // Saturation adjustments
  { label: "Grayscale", hueShift: 0, saturationScale: 0, lightnessScale: 1 },
  { label: "Muted", hueShift: 0, saturationScale: 0.6, lightnessScale: 1 },
  { label: "Vibrant", hueShift: 0, saturationScale: 1.4, lightnessScale: 1 },

  // Lightness adjustments
  { label: "Dimmer", hueShift: 0, saturationScale: 1, lightnessScale: 0.8 },
  { label: "Brighter", hueShift: 0, saturationScale: 1, lightnessScale: 1.2 },

  // Combined adjustments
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

/** True for the neutral adjustment (no hue shift, both scales 1). */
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
  styles: ThemeModeStyles,
  adjustments: HSLAdjustments,
  extraColorKeys: readonly string[]
): ThemeModeStyles {
  const next: ThemeModeStyles = { ...styles }
  // The adjustment touches the per-mode colours (shadow-color included).
  for (const key of COLOR_STYLE_KEYS) {
    const value = styles[key]
    if (value) next[key] = adjustColor(value, adjustments)
  }
  for (const key of extraColorKeys) {
    const value = styles[key]
    if (value) next[key] = adjustColor(value, adjustments)
  }
  return next
}

/**
 * Apply an adjustment to every per-mode colour of both modes, plus the given
 * Host extra colours (getExtraColorKeys()) that are set.
 */
export function adjustThemeStyles(
  base: ThemeStyles,
  adjustments: HSLAdjustments,
  extraColorKeys: readonly string[] = []
): ThemeStyles {
  return {
    light: adjustMode(base.light, adjustments, extraColorKeys),
    dark: adjustMode(base.dark, adjustments, extraColorKeys),
  }
}
