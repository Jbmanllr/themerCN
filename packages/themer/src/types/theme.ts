// The theme data model: the CSS custom properties a theme sets (named as the
// variables, without the `--`), one mode's styles, presets, and the style-key
// families.
//
// Contract:
// - Each style-key family (colours, fonts, spacing, shadow inputs) has one
//   `as const` list here. Its union type and every derived list
//   (THEME_STYLE_KEYS, COLOR_STYLE_KEYS, PER_MODE_STYLE_KEYS,
//   COMMON_STYLE_KEYS, ThemeStyleProps) are computed from it, so adding a
//   token is one edit.
// - ThemeStyleProps is every built-in key a mode stores: 32 colours, four
//   fonts, six shadow parameters, radius, spacing and letter-spacing.
//   ThemeModeStyles adds the host's extra colours on top.
// - COMMON_STYLE_KEYS (fonts, radius, spacing, letter-spacing, and the four
//   shadow length parameters) are written to light and dark together
//   (updateCommonStyle); PER_MODE_STYLE_KEYS (the 32 colours, shadow-color,
//   and shadow-opacity) stay per mode.
// - A preset (PartialThemeStyles) lists only the keys it changes. Read its
//   colours through resolvePresetStyles (config/presets.ts), never from
//   `styles` directly.

import type { ThemeDesignAxes, ThemeExpertOverrides } from "./design-axes"
import type { ThemeFamilyOverrides } from "./families"

/**
 * The 32 shadcn/ui colour variable names: the colour family's one source.
 * Every colour union and list derives from it.
 */
export const THEME_COLOR_KEYS = [
  "background",
  "foreground",
  "card",
  "card-foreground",
  "popover",
  "popover-foreground",
  "primary",
  "primary-foreground",
  "secondary",
  "secondary-foreground",
  "muted",
  "muted-foreground",
  "accent",
  "accent-foreground",
  "destructive",
  "destructive-foreground",
  "border",
  "input",
  "ring",
  "chart-1",
  "chart-2",
  "chart-3",
  "chart-4",
  "chart-5",
  "sidebar",
  "sidebar-foreground",
  "sidebar-primary",
  "sidebar-primary-foreground",
  "sidebar-accent",
  "sidebar-accent-foreground",
  "sidebar-border",
  "sidebar-ring",
] as const

export type ThemeColorKey = (typeof THEME_COLOR_KEYS)[number]

// Style keys that carry a font-family value (`font-heading` resolves to serif
// for tweakcn presets via resolvePresetStyles). Line comment so head-script
// and next entries don't carry internal TSDoc.
export const THEME_FONT_KEYS = [
  "font-sans",
  "font-heading",
  "font-serif",
  "font-mono",
] as const

export type ThemeFontKey = (typeof THEME_FONT_KEYS)[number]

/**
 * The six inputs tweakcn's shadow map is computed from: the shadow family's
 * one source.
 */
export const SHADOW_INPUT_KEYS = [
  "shadow-color",
  "shadow-opacity",
  "shadow-blur",
  "shadow-spread",
  "shadow-offset-x",
  "shadow-offset-y",
] as const

export type ThemeShadowKey = (typeof SHADOW_INPUT_KEYS)[number]

/**
 * Radius, spacing and letter spacing: the spacing family's one source.
 * `spacing` is the only optional key of ThemeStyleProps.
 */
const THEME_SPACING_KEYS = ["radius", "spacing", "letter-spacing"] as const

export type ThemeSpacingKey = (typeof THEME_SPACING_KEYS)[number]

/**
 * Joins key lists. A call rather than array spreads, so the bundler can drop
 * the derived lists from entries that use none of them (the head script and
 * the Next.js entry need only THEME_FONT_KEYS).
 */
function joinKeys<const Lists extends readonly (readonly string[])[]>(
  ...lists: Lists
): readonly Lists[number][number][] {
  return lists.flat()
}

/** Every built-in style key, family by family. */
export const THEME_STYLE_KEYS = /* @__PURE__ */ joinKeys(
  THEME_COLOR_KEYS,
  THEME_FONT_KEYS,
  THEME_SPACING_KEYS,
  SHADOW_INPUT_KEYS
)

type ThemeStyleKey = (typeof THEME_STYLE_KEYS)[number]

/**
 * Style properties for a single theme mode (light or dark): every built-in
 * key, `spacing` optional. A type alias, not an interface, so it stays
 * assignable to ThemeModeStyles (an interface has no implicit index
 * signature).
 */
export type ThemeStyleProps = {
  [K in Exclude<ThemeStyleKey, "spacing">]: string
} & { spacing?: string }

/**
 * Values of Host extra colours (ThemerConfig.extraColors) by CSS custom
 * property name without `--`. Optional by nature: an extra a theme does not
 * set is absent, and the host's own CSS value shows.
 */
type ExtraColorValues = { [extraKey: string]: string | undefined }

/**
 * One mode's styles as the editor stores them: every built-in key (typed as
 * in ThemeStyleProps) plus any Host extra colours that have a value.
 */
export type ThemeModeStyles = ThemeStyleProps & ExtraColorValues

export interface ThemeStyles {
  light: ThemeModeStyles
  dark: ThemeModeStyles
}

export type ThemeMode = "light" | "dark"

/**
 * HSL adjustment values for color manipulation: `hueShift` in degrees, the
 * two scales as multipliers (1 = unchanged). Neutral is `{ 0, 1, 1 }`
 * (defaultHSLAdjustments in config/defaults.ts).
 */
export interface HSLAdjustments {
  hueShift: number
  saturationScale: number
  lightnessScale: number
}

/**
 * Partial style properties for presets (only define colors you want to
 * override). Host extra colours may be included; a preset that leaves one
 * out leaves it unset.
 */
export type PartialThemeStyleProps = Partial<ThemeStyleProps> & ExtraColorValues

/**
 * A Preset's styles (`ThemePreset.styles`): per mode, only the tokens the
 * Preset changes. The Themer fills the rest from the built-in defaults.
 */
export interface PartialThemeStyles {
  /**
   * Light-mode tokens the Preset sets, keyed by token name without `--`
   * (`primary`, `radius`, `font-sans`, or a Host extra colour key).
   */
  light: PartialThemeStyleProps
  /**
   * Dark-mode tokens the Preset sets. A token left out here takes its value
   * from `light`, then from the built-in dark defaults, except `shadow-opacity`,
   * which derives from an explicit light value via Law 4 (`0` or `>= 0.8`
   * verbatim, otherwise `min(0.85, light * 2)`) or falls back to `"0.25"` when
   * omitted in both modes.
   */
  dark: PartialThemeStyleProps
}

/**
 * A Preset: a named Theme the preset picker offers as a starting point.
 * `styles` lists only the keys the Preset changes; the Themer fills the rest
 * from the built-in defaults (internally, resolvePresetStyles).
 */
export interface ThemePreset {
  /**
   * Unique id, persisted as the Theme's preset. A Host Preset with a
   * built-in id replaces that built-in Preset.
   */
  id: string
  /**
   * Name shown in the preset picker. Host-only Presets keep their array order
   * (with `defaultPreset` promoted first), Flagship Presets stay in curated
   * order, and Classic Catalog Presets sort alphabetically by label.
   */
  label: string
  /** Free-form description; the Themer UI does not show it. */
  description?: string
  /** Free-form origin tag; the Themer UI does not read it. */
  source?: string
  /**
   * Date string (ISO 8601). The picker shows a "New" badge for 5 days after
   * it.
   */
  createdAt?: string
  /**
   * Token values by mode, CSS custom property names without `--` (`primary`,
   * `font-sans`, `radius`, and any Host extra colour). Light is laid over the
   * defaults; dark is laid over the Preset's resolved light values (with
   * omitted dark `shadow-opacity` derived via Law 4 instead of copying light
   * verbatim).
   */
  styles: PartialThemeStyles
  /**
   * Optional Layer 2 Design Axis selections for the Preset. Any omitted axis
   * falls back to the neutral `DEFAULT_DESIGN_AXES` baseline (`flat`/`unified`).
   */
  axes?: Partial<ThemeDesignAxes>
  /**
   * Optional sparse Layer 3 discrete or continuous overrides unlocked by the
   * Preset. Omitted keys derive automatically from `axes`.
   */
  overrides?: ThemeExpertOverrides
  /**
   * Optional sparse Layer 3 Component Family overrides keyed by family id.
   * Untouched families inherit global derived tokens and emit zero scoped CSS
   * variables.
   */
  familyOverrides?: ThemeFamilyOverrides
}

/**
 * The export's colour formats: the one list. Its union, the format menu and
 * the check of a stored preference (stores/persisted-state.ts) derive from
 * it, so a new format is one edit.
 */
export const COLOR_FORMATS = ["hex", "rgb", "hsl", "oklch"] as const

export type ColorFormat = (typeof COLOR_FORMATS)[number]

/** Supported CSS export modes (`"full"` standalone vs `"minimal"` diff against stock shadcn v4). */
export const CSS_EXPORT_MODES = ["full", "minimal"] as const

export type CssExportMode = (typeof CSS_EXPORT_MODES)[number]

/**
 * Colour-valued style keys: the 32 shadcn colours plus `shadow-color`.
 * Kept strictly colour-only so HSL adjustments and CSS colour parsers never
 * touch non-colour per-mode keys like `shadow-opacity`. Host extra colours
 * are not in it (config/extra-colors.ts).
 */
export const COLOR_STYLE_KEYS = /* @__PURE__ */ joinKeys(THEME_COLOR_KEYS, [
  "shadow-color",
] as const satisfies readonly ThemeShadowKey[])

/**
 * Style keys each mode holds independently: the 33 colour keys plus
 * `shadow-opacity` (dark mode carries its own shadow opacity).
 */
export const PER_MODE_STYLE_KEYS = /* @__PURE__ */ joinKeys(COLOR_STYLE_KEYS, [
  "shadow-opacity",
] as const satisfies readonly ThemeShadowKey[])

export type PerModeStyleKey = (typeof PER_MODE_STYLE_KEYS)[number]

/** A style key that `updateCommonStyle` writes to both modes. */
export type CommonStyleKey = Exclude<ThemeStyleKey, PerModeStyleKey>

const PER_MODE_STYLE_KEY_SET: ReadonlySet<string> = /* @__PURE__ */ new Set(
  PER_MODE_STYLE_KEYS
)

function isCommonStyleKey(key: string): key is CommonStyleKey {
  return (
    !PER_MODE_STYLE_KEY_SET.has(key) &&
    (THEME_STYLE_KEYS as readonly string[]).includes(key)
  )
}

/**
 * Style keys shared by both modes: fonts, radius, spacing, letter-spacing,
 * and the four shadow length parameters (blur, spread, offset-x, offset-y).
 * The editor writes them to light and dark together (`updateCommonStyle`).
 */
export const COMMON_STYLE_KEYS: readonly CommonStyleKey[] =
  /* @__PURE__ */ THEME_STYLE_KEYS.filter(isCommonStyleKey)
