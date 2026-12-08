// Adapted from tweakcn (Apache-2.0, github.com/jnsahaj/tweakcn @ a3b47b37); modified for themercn.
//
// Shadow scale from the six shadow parameters, with tweakcn's getShadowMap
// semantics (utils/shadows.ts): every size uses the user's offset, blur and
// spread verbatim; sizes differ only in opacity (x0.5 for 2xs/xs, x1 for
// sm..xl, x2.5 for 2xl) and, for sm..xl, a second layer with a fixed offset
// and blur and the spread minus 1px (`shadow` equals `shadow-sm`). Never scale
// the user's offset, blur or spread per size: that made a preset's shadows
// (e.g. neo-brutalism's hard offset) look unlike tweakcn's; shadows.test.ts pins
// tweakcn's strings. Change from tweakcn: the map is computed for an explicit
// mode (export writes both).
//
// See: packages/themer/ARCHITECTURE.md ("Applying a theme").

import type { ThemeEditorState, ThemeMode, ThemeStyleProps } from "../types"
import type { ThemeShadowKey } from "../types/theme"
import { defaultLightStyles, getDefaultModeStyles } from "../config/defaults"
import { colorToHslChannels } from "./color-converter"
import { parseLength } from "./length"

/** The shadow scale keys, in Tailwind order (`shadow` is the base size). */
export const SHADOW_SCALE_KEYS = [
  "shadow-2xs",
  "shadow-xs",
  "shadow-sm",
  "shadow",
  "shadow-md",
  "shadow-lg",
  "shadow-xl",
  "shadow-2xl",
] as const

/**
 * Raw CSS custom property aliases exported in `:root`/`.dark` (`--shadow-x`, ...)
 * and accepted by the CSS importer, mapped to their editor shadow style keys.
 */
export const SHADOW_CSS_ALIASES: readonly (readonly [
  string,
  ThemeShadowKey,
])[] = [
  ["x", "shadow-offset-x"],
  ["y", "shadow-offset-y"],
  ["blur", "shadow-blur"],
  ["spread", "shadow-spread"],
  ["opacity", "shadow-opacity"],
  ["color", "shadow-color"],
] as const

type ShadowScaleKey = (typeof SHADOW_SCALE_KEYS)[number]

export type ShadowMap = Record<ShadowScaleKey, string>

const DEFAULT_SHADOW_PARAMS = {
  color: defaultLightStyles["shadow-color"],
  opacity: parseFloat(defaultLightStyles["shadow-opacity"]),
  blur: parseLength(defaultLightStyles["shadow-blur"], "px", 3),
  spread: parseLength(defaultLightStyles["shadow-spread"], "px", 0),
  offsetX: parseLength(defaultLightStyles["shadow-offset-x"], "px", 0),
  offsetY: parseLength(defaultLightStyles["shadow-offset-y"], "px", 1),
} as const

/**
 * The shadow scale for one mode's shadow styles. Missing parameters fall back
 * to that mode's default theme.
 */
export function getModeShadowMap(
  modeStyles: Partial<Pick<ThemeStyleProps, ThemeShadowKey>>,
  mode: ThemeMode = "light"
): ShadowMap {
  const defaults = getDefaultModeStyles(mode)
  const shadowColor = modeStyles["shadow-color"] ?? defaults["shadow-color"]
  const offsetX = modeStyles["shadow-offset-x"] ?? defaults["shadow-offset-x"]
  const offsetY = modeStyles["shadow-offset-y"] ?? defaults["shadow-offset-y"]
  const blur = modeStyles["shadow-blur"] ?? defaults["shadow-blur"]
  const spread = modeStyles["shadow-spread"] ?? defaults["shadow-spread"]
  const opacity = parseFloat(
    modeStyles["shadow-opacity"] ?? defaults["shadow-opacity"]
  )

  const hsl = colorToHslChannels(shadowColor)
  const color = (opacityMultiplier: number) =>
    `hsl(${hsl} / ${(opacity * opacityMultiplier).toFixed(2)})`

  const firstLayer = (opacityMultiplier: number) =>
    `${offsetX} ${offsetY} ${blur} ${spread} ${color(opacityMultiplier)}`

  // Same offset X and colour as the first layer, a fixed offset Y and blur
  // per size, and the first layer's spread minus one pixel.
  const secondLayer = (fixedOffsetY: string, fixedBlur: string): string => {
    const spread2 = `${parseLength(spread, "px", 0) - 1}px`
    return `${offsetX} ${fixedOffsetY} ${fixedBlur} ${spread2} ${color(1.0)}`
  }

  return {
    "shadow-2xs": firstLayer(0.5),
    "shadow-xs": firstLayer(0.5),
    "shadow-sm": `${firstLayer(1.0)}, ${secondLayer("1px", "2px")}`,
    shadow: `${firstLayer(1.0)}, ${secondLayer("1px", "2px")}`,
    "shadow-md": `${firstLayer(1.0)}, ${secondLayer("2px", "4px")}`,
    "shadow-lg": `${firstLayer(1.0)}, ${secondLayer("4px", "6px")}`,
    "shadow-xl": `${firstLayer(1.0)}, ${secondLayer("8px", "10px")}`,
    "shadow-2xl": firstLayer(2.5),
  }
}

/**
 * The shadow scale for one mode (defaults to the state's current mode).
 * Missing parameters fall back to the default theme, as tweakcn does.
 */
export function getShadowMap(
  themeState: ThemeEditorState,
  mode: ThemeMode = themeState.currentMode
): ShadowMap {
  return getModeShadowMap(themeState.styles[mode], mode)
}

/**
 * The six shadow parameters as numbers (lengths in px, whichever unit they
 * were stored in). A missing or unreadable number, or a missing colour, falls
 * back on its own to that mode's default theme shadow, not the whole shadow.
 * The shadow controls read their starting values from here.
 */
export function getShadowParams(
  styles: Partial<Pick<ThemeStyleProps, ThemeShadowKey>>,
  mode: ThemeMode = "light"
): {
  color: string
  opacity: number
  blur: number
  spread: number
  offsetX: number
  offsetY: number
} {
  const defaults = getDefaultModeStyles(mode)
  const defaultOpacity = parseFloat(defaults["shadow-opacity"])
  const opacity = parseFloat(
    styles["shadow-opacity"] || defaults["shadow-opacity"]
  )
  return {
    color: styles["shadow-color"] || DEFAULT_SHADOW_PARAMS.color,
    opacity: Number.isFinite(opacity) ? opacity : defaultOpacity,
    blur: parseLength(styles["shadow-blur"], "px", DEFAULT_SHADOW_PARAMS.blur),
    spread: parseLength(
      styles["shadow-spread"],
      "px",
      DEFAULT_SHADOW_PARAMS.spread
    ),
    offsetX: parseLength(
      styles["shadow-offset-x"],
      "px",
      DEFAULT_SHADOW_PARAMS.offsetX
    ),
    offsetY: parseLength(
      styles["shadow-offset-y"],
      "px",
      DEFAULT_SHADOW_PARAMS.offsetY
    ),
  }
}
