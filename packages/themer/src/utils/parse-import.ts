// Pure import snapshot builder converting a parsed full-theme import
// (`ParsedThemeCss` with `isSnapshot: true`) into a complete 5-domain
// `ThemeState` without leaking Host `defaultPreset` pins.

import { defaultThemeState } from "../config/defaults"
import { resolveCustomShadowScale } from "../config/theme-normalization"
import type { ThemeMode, ThemeState } from "../types"
import type { ParsedThemeCss } from "./parse-css"

/**
 * Materializes a complete 5-domain `ThemeState` snapshot from a parsed import
 * payload, filling omitted fields from the neutral built-in baseline while
 * preserving `currentMode`.
 */
export function buildSnapshotFromParsed(
  parsed: ParsedThemeCss,
  currentMode: ThemeMode
): ThemeState {
  const shadows = parsed.finish.shadows
    ? resolveCustomShadowScale(parsed.finish.shadows)
    : undefined
  return {
    presetId: parsed.presetId !== undefined ? parsed.presetId : null,
    currentMode,
    ...(parsed.appliedMix ? { appliedMix: parsed.appliedMix } : {}),
    color: {
      ...defaultThemeState.color,
      ...parsed.color,
      light: {
        ...defaultThemeState.color.light,
        ...(parsed.color.light ?? {}),
      },
      dark: {
        ...defaultThemeState.color.dark,
        ...(parsed.color.dark ?? {}),
      },
      hslAdjustments:
        parsed.color.hslAdjustments ?? defaultThemeState.color.hslAdjustments,
    },
    typography: {
      ...defaultThemeState.typography,
      ...parsed.typography,
      fonts: {
        ...defaultThemeState.typography.fonts,
        ...(parsed.typography.fonts ?? {}),
      },
    },
    framing: {
      ...defaultThemeState.framing,
      ...parsed.framing,
    },
    finish: {
      ...defaultThemeState.finish,
      ...parsed.finish,
      shadows,
    },
    interaction: {
      ...defaultThemeState.interaction,
      ...parsed.interaction,
    },
    familyOverrides: parsed.familyOverrides,
    componentOverrides: parsed.componentOverrides,
  }
}
