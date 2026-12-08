// The package's built-in default theme and neutral HSL adjustment. This
// is tweakcn's default; a Host's own brand reaches the editor as a Host
// Preset (`<Themer presets>`, README "`<Themer>` props").
//
// Contract: defaultLightStyles and defaultDarkStyles are the base that
// resolvePresetStyles (presets.ts) merges every preset over, so each style
// key is defined here and a preset may list only the keys it changes. A key
// added to ThemeStyleProps needs a value in both objects.

import type {
  ThemeStyleProps,
  ThemeStyles,
  ThemeEditorState,
  ThemeMode,
  HSLAdjustments,
} from "../types"
import { DEFAULT_DESIGN_AXES } from "../types/design-axes"

/**
 * Id of the built-in default Preset (presets.ts registers it under this id):
 * the Preset a fresh Theme is on, and the one an unknown id resolves to.
 */
export const BUILT_IN_DEFAULT_PRESET_ID = "default"

export const defaultHSLAdjustments: HSLAdjustments = {
  hueShift: 0,
  saturationScale: 1,
  lightnessScale: 1,
}

const defaultSharedStyles = {
  "chart-1": "oklch(0.81 0.10 252)",
  "chart-2": "oklch(0.62 0.19 260)",
  "chart-3": "oklch(0.55 0.22 263)",
  "chart-4": "oklch(0.49 0.22 264)",
  "chart-5": "oklch(0.42 0.18 266)",

  "font-sans":
    "ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, 'Noto Sans', sans-serif, 'Apple Color Emoji', 'Segoe UI Emoji', 'Segoe UI Symbol', 'Noto Color Emoji'",
  "font-heading": 'ui-serif, Georgia, Cambria, "Times New Roman", Times, serif',
  "font-serif": 'ui-serif, Georgia, Cambria, "Times New Roman", Times, serif',
  "font-mono":
    'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace',

  "shadow-color": "oklch(0 0 0)",
  "shadow-blur": "3px",
  "shadow-spread": "0px",
  "shadow-offset-x": "0",
  "shadow-offset-y": "1px",

  radius: "0.625rem",
  spacing: "0.25rem",
  "letter-spacing": "0em",
} as const

export const defaultLightStyles: ThemeStyleProps = {
  ...defaultSharedStyles,
  "shadow-opacity": "0.1",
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

export const defaultDarkStyles: ThemeStyleProps = {
  ...defaultSharedStyles,
  "shadow-opacity": "0.25",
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

const defaultThemeStyles: ThemeStyles = {
  light: defaultLightStyles,
  dark: defaultDarkStyles,
}

/** Default built-in styles for `mode`. */
export function getDefaultModeStyles(mode: ThemeMode): ThemeStyleProps {
  return mode === "dark" ? defaultDarkStyles : defaultLightStyles
}

/**
 * Derive dark-mode `shadow-opacity` from an explicit light-mode value
 * (Law 4): `0` stays `"0"`, values `>= 0.8` stay verbatim, and all other
 * positive values double up to a `0.85` cap. Unreadable values fall back to
 * dark mode's default (`"0.25"`).
 */
export function deriveDarkShadowOpacity(lightOpacity: string): string {
  const parsed = Number.parseFloat(lightOpacity)
  if (!Number.isFinite(parsed)) return defaultDarkStyles["shadow-opacity"]
  if (parsed <= 0) return "0"
  if (parsed >= 0.8) return lightOpacity
  const doubled = Math.min(0.85, parsed * 2)
  return Number.isInteger(doubled)
    ? doubled.toString()
    : doubled.toFixed(2).replace(/\.?0+$/, "")
}

export const defaultThemeState: ThemeEditorState = {
  styles: defaultThemeStyles,
  axes: { ...DEFAULT_DESIGN_AXES },
  overrides: {},
  familyOverrides: {},
  currentMode: "light",
  preset: BUILT_IN_DEFAULT_PRESET_ID,
  hslAdjustments: defaultHSLAdjustments,
}
