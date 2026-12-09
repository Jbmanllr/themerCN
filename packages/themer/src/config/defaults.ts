// The package's built-in v2 5-domain default Theme and neutral HSL adjustment.
// A Host's own brand reaches the editor as a Host Preset (`<Themer presets>`).
//
// Contract:
// - `DEFAULT_COLOR_LIGHT` and `DEFAULT_COLOR_DARK` are the base that
//   `resolvePreset` (presets.ts) and `resolveColorPalette` (palettes.ts) merge
//   every preset over, so all 32 shadcn/ui colour keys are defined in both.
// - `defaultThemeState.finish.shadows` is omitted (`undefined`) so the default
//   Theme uses zero custom shadow scale override.

import type {
  CustomShadowScale,
  HSLAdjustments,
  ThemeColorDomain,
  ThemeColorTokens,
  ThemeFinishDomain,
  ThemeFontSlots,
  ThemeFramingDomain,
  ThemeInteractionDomain,
  ThemeMode,
  ThemeState,
  ThemeTypographyDomain,
} from "../types"

/**
 * Id of the built-in default Preset (presets.ts registers it under this id):
 * the Preset a fresh Theme starts on, and the fallback for unknown ids.
 */
export const BUILT_IN_DEFAULT_PRESET_ID = "default"

/** Neutral HSL adjustment values (`hueShift: 0`, scales `1`). */
export const defaultHSLAdjustments: HSLAdjustments = {
  hueShift: 0,
  saturationScale: 1,
  lightnessScale: 1,
}

/** Built-in default 4-slot font stacks. */
export const DEFAULT_FONT_SLOTS: Readonly<ThemeFontSlots> = {
  sans: "ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, 'Noto Sans', sans-serif, 'Apple Color Emoji', 'Segoe UI Emoji', 'Segoe UI Symbol', 'Noto Color Emoji'",
  heading: 'ui-serif, Georgia, Cambria, "Times New Roman", Times, serif',
  serif: 'ui-serif, Georgia, Cambria, "Times New Roman", Times, serif',
  mono: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace',
}

/**
 * Baseline custom shadow scale used when initializing a custom shadow override
 * or resolving omitted fields of a Preset's `finish.shadows`.
 */
export const DEFAULT_CUSTOM_SHADOW_SCALE: Readonly<CustomShadowScale> = {
  blur: "3px",
  spread: "0px",
  offsetX: "0",
  offsetY: "1px",
  light: {
    color: "oklch(0 0 0)",
    opacity: "0.1",
  },
  dark: {
    color: "oklch(0 0 0)",
    opacity: "0.25",
  },
}

const DEFAULT_CHART_COLORS = {
  "chart-1": "oklch(0.81 0.10 252)",
  "chart-2": "oklch(0.62 0.19 260)",
  "chart-3": "oklch(0.55 0.22 263)",
  "chart-4": "oklch(0.49 0.22 264)",
  "chart-5": "oklch(0.42 0.18 266)",
} as const

/** Built-in default light-mode 32 shadcn/ui colour tokens. */
export const DEFAULT_COLOR_LIGHT: ThemeColorTokens = {
  ...DEFAULT_CHART_COLORS,
  background: "oklch(1 0 0)",
  foreground: "oklch(0.145 0 0)",
  card: "oklch(1 0 0)",
  "card-foreground": "oklch(0.145 0 0)",
  popover: "oklch(1 0 0)",
  "popover-foreground": "oklch(0.145 0 0)",

  primary: "oklch(0.205 0 0)",
  "primary-foreground": "oklch(0.985 0 0)",
  secondary: "oklch(0.97 0 0)",
  "secondary-foreground": "oklch(0.205 0 0)",
  muted: "oklch(0.97 0 0)",
  "muted-foreground": "oklch(0.556 0 0)",
  accent: "oklch(0.97 0 0)",
  "accent-foreground": "oklch(0.205 0 0)",
  destructive: "oklch(0.577 0.245 27.325)",
  "destructive-foreground": "oklch(1 0 0)",

  border: "oklch(0.922 0 0)",
  input: "oklch(0.922 0 0)",
  ring: "oklch(0.708 0 0)",

  sidebar: "oklch(0.985 0 0)",
  "sidebar-foreground": "oklch(0.145 0 0)",
  "sidebar-primary": "oklch(0.205 0 0)",
  "sidebar-primary-foreground": "oklch(0.985 0 0)",
  "sidebar-accent": "oklch(0.97 0 0)",
  "sidebar-accent-foreground": "oklch(0.205 0 0)",
  "sidebar-border": "oklch(0.922 0 0)",
  "sidebar-ring": "oklch(0.708 0 0)",
}

/** Built-in default dark-mode 32 shadcn/ui colour tokens. */
export const DEFAULT_COLOR_DARK: ThemeColorTokens = {
  ...DEFAULT_CHART_COLORS,
  background: "oklch(0.145 0 0)",
  foreground: "oklch(0.985 0 0)",
  card: "oklch(0.205 0 0)",
  "card-foreground": "oklch(0.985 0 0)",
  popover: "oklch(0.269 0 0)",
  "popover-foreground": "oklch(0.985 0 0)",

  primary: "oklch(0.922 0 0)",
  "primary-foreground": "oklch(0.205 0 0)",
  secondary: "oklch(0.269 0 0)",
  "secondary-foreground": "oklch(0.985 0 0)",
  muted: "oklch(0.269 0 0)",
  "muted-foreground": "oklch(0.708 0 0)",
  accent: "oklch(0.371 0 0)",
  "accent-foreground": "oklch(0.985 0 0)",
  destructive: "oklch(0.704 0.191 22.216)",
  "destructive-foreground": "oklch(0.985 0 0)",

  border: "oklch(0.275 0 0)",
  input: "oklch(0.325 0 0)",
  ring: "oklch(0.556 0 0)",

  sidebar: "oklch(0.205 0 0)",
  "sidebar-foreground": "oklch(0.985 0 0)",
  "sidebar-primary": "oklch(0.488 0.243 264.376)",
  "sidebar-primary-foreground": "oklch(0.985 0 0)",
  "sidebar-accent": "oklch(0.269 0 0)",
  "sidebar-accent-foreground": "oklch(0.985 0 0)",
  "sidebar-border": "oklch(0.275 0 0)",
  "sidebar-ring": "oklch(0.439 0 0)",
}

/** Default built-in 32 colour tokens for `mode`. */
export function getDefaultColorTokens(mode: ThemeMode): ThemeColorTokens {
  return mode === "dark" ? DEFAULT_COLOR_DARK : DEFAULT_COLOR_LIGHT
}

/**
 * Derive dark-mode `shadow-opacity` from an explicit light-mode value
 * (Law 4): `0` stays `"0"`, values `>= 0.8` stay verbatim, and all other
 * positive values double up to a `0.85` cap. Unreadable values fall back to
 * dark mode's default (`"0.25"`).
 */
export function deriveDarkShadowOpacity(lightOpacity: string): string {
  const parsed = Number.parseFloat(lightOpacity)
  if (!Number.isFinite(parsed)) return DEFAULT_CUSTOM_SHADOW_SCALE.dark.opacity
  if (parsed <= 0) return "0"
  if (parsed >= 0.8) return lightOpacity
  const doubled = Math.min(0.85, parsed * 2)
  return Number.isInteger(doubled)
    ? doubled.toString()
    : doubled.toFixed(2).replace(/\.?0+$/, "")
}

/** Neutral default Color domain baseline. */
export const DEFAULT_COLOR_DOMAIN: Readonly<
  Omit<ThemeColorDomain, "checkpoint">
> = {
  paletteId: BUILT_IN_DEFAULT_PRESET_ID,
  light: DEFAULT_COLOR_LIGHT,
  dark: DEFAULT_COLOR_DARK,
  neutralTint: "neutral",
  contrastLevel: "standard",
  accentChroma: "balanced",
  regionPolarity: "matched",
  hslAdjustments: defaultHSLAdjustments,
}

/** Neutral default Typography domain baseline. */
export const DEFAULT_TYPOGRAPHY_DOMAIN: Readonly<ThemeTypographyDomain> = {
  pairing: "system",
  fonts: DEFAULT_FONT_SLOTS,
  opticalTracking: "normal",
  letterSpacing: "0em",
}

/** Neutral default Framing & Geometry domain baseline. */
export const DEFAULT_FRAMING_DOMAIN: Readonly<ThemeFramingDomain> = {
  shell: "auto",
  page: "open",
  envelope: "unified",
  header: "integrated",
  footer: "integrated",
  controlShape: "matched",
  radius: "0.625rem",
  spacing: "0.25rem",
  density: "standard",
  radiusMode: "concentric",
}

/** Neutral default Finish & Depth domain baseline (no custom shadow scale). */
export const DEFAULT_FINISH_DOMAIN: Readonly<ThemeFinishDomain> = {
  profile: "flat",
  fieldFill: "outlined",
}

/** Neutral default Motion & Interaction domain baseline. */
export const DEFAULT_INTERACTION_DOMAIN: Readonly<ThemeInteractionDomain> = {
  motion: "crisp",
}

/** Default built-in v2 5-domain `ThemeState`. */
export const defaultThemeState: ThemeState = {
  color: DEFAULT_COLOR_DOMAIN,
  typography: DEFAULT_TYPOGRAPHY_DOMAIN,
  framing: DEFAULT_FRAMING_DOMAIN,
  finish: DEFAULT_FINISH_DOMAIN,
  interaction: DEFAULT_INTERACTION_DOMAIN,
  familyOverrides: {},
  componentOverrides: {},
  currentMode: "light",
  presetId: BUILT_IN_DEFAULT_PRESET_ID,
}
