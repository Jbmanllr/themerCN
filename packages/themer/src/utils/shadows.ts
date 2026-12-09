// Adapted from tweakcn (Apache-2.0, github.com/jnsahaj/tweakcn @ a3b47b37); modified for themercn.
//
// Shadow scale from the mode-aware `CustomShadowScale` parameters (`finish.shadows`):
// every size uses the mode's resolved offset, blur, and spread verbatim
// (`scale[mode][k] ?? scale[k]`), supporting mode-divergent geometry such as
// `doom-64` (light `4px` blur vs dark `5px` blur).
//
// See: packages/themer/ARCHITECTURE.md ("Applying a theme").

import type {
  CustomShadowScale,
  ThemeMode,
  ThemeShadowKey,
  ThemeState,
} from "../types"
import { DEFAULT_CUSTOM_SHADOW_SCALE } from "../config/defaults"
import { colorToHslChannels } from "./color-converter"
import { formatCssNumber, parseLength } from "./length"

const HSL_CHANNELS_RE = /^-?[\d.]+ [\d.]+% [\d.]+%$/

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
 * and accepted by the CSS importer, mapped to their canonical shadow input keys.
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

/** Resolved concrete 6 shadow inputs for one Color mode. */
export interface ResolvedModeShadowInputs {
  readonly color: string
  readonly opacity: string
  readonly blur: string
  readonly spread: string
  readonly offsetX: string
  readonly offsetY: string
}

const DEFAULT_SHADOW_NUMERIC = {
  color: DEFAULT_CUSTOM_SHADOW_SCALE.light.color,
  blur: parseLength(DEFAULT_CUSTOM_SHADOW_SCALE.blur, "px", 3),
  spread: parseLength(DEFAULT_CUSTOM_SHADOW_SCALE.spread, "px", 0),
  offsetX: parseLength(DEFAULT_CUSTOM_SHADOW_SCALE.offsetX, "px", 0),
  offsetY: parseLength(DEFAULT_CUSTOM_SHADOW_SCALE.offsetY, "px", 1),
} as const

/**
 * Resolve all six concrete shadow inputs for `mode` from a `CustomShadowScale`
 * (or defaults when `scale` is `undefined`), applying sparse per-mode geometry
 * overrides (`scale[mode][k] ?? scale[k]`).
 */
export function resolveModeShadowInputs(
  scale: CustomShadowScale | undefined,
  mode: ThemeMode = "light"
): ResolvedModeShadowInputs {
  const source = scale ?? DEFAULT_CUSTOM_SHADOW_SCALE
  const spec = source[mode]
  return {
    color: spec.color,
    opacity: spec.opacity,
    blur: spec.blur ?? source.blur,
    spread: spec.spread ?? source.spread,
    offsetX: spec.offsetX ?? source.offsetX,
    offsetY: spec.offsetY ?? source.offsetY,
  }
}

const SHADOW_HSL_CACHE_LIMIT = 128
const shadowHslCache = new Map<string, string>()

/**
 * Memoize `colorToHslChannels` by colour string (bounded, zero `JSON.stringify`)
 * so light and dark modes sharing a shadow colour parse it at most once across
 * both modes and across mode toggles.
 */
function cachedColorToHslChannels(color: string): string {
  const cached = shadowHslCache.get(color)
  if (cached !== undefined) return cached
  const hsl = colorToHslChannels(color)
  if (shadowHslCache.size >= SHADOW_HSL_CACHE_LIMIT) {
    const oldest = shadowHslCache.keys().next().value
    if (oldest !== undefined) shadowHslCache.delete(oldest)
  }
  shadowHslCache.set(color, hsl)
  return hsl
}

/**
 * The shadow scale for one mode from `CustomShadowScale`. Missing scale falls
 * back to `DEFAULT_CUSTOM_SHADOW_SCALE`.
 */
export function getModeShadowMap(
  scale: CustomShadowScale | undefined,
  mode: ThemeMode = "light"
): ShadowMap {
  const inputs = resolveModeShadowInputs(scale, mode)
  const rawOpacity = parseFloat(inputs.opacity)
  const defaultOpacity = parseFloat(DEFAULT_CUSTOM_SHADOW_SCALE[mode].opacity)
  const opacity = Number.isFinite(rawOpacity)
    ? Math.min(1, Math.max(0, rawOpacity))
    : defaultOpacity
  const hsl = cachedColorToHslChannels(inputs.color)
  const isParsedHsl = HSL_CHANNELS_RE.test(hsl)
  const color = (opacityMultiplier: number) => {
    if (isParsedHsl) {
      return `hsl(${hsl} / ${(opacity * opacityMultiplier).toFixed(2)})`
    }
    const pct = formatCssNumber(
      Math.min(100, Math.max(0, opacity * opacityMultiplier * 100)),
      2
    )
    return `color-mix(in oklab, ${inputs.color} ${pct}%, transparent)`
  }

  const firstLayer = (opacityMultiplier: number) =>
    `${inputs.offsetX} ${inputs.offsetY} ${inputs.blur} ${inputs.spread} ${color(opacityMultiplier)}`

  // Same offset X and colour as the first layer, a fixed offset Y and blur
  // per size, and the first layer's spread minus one pixel.
  const secondLayer = (fixedOffsetY: string, fixedBlur: string): string => {
    const spread2 = `${parseLength(inputs.spread, "px", 0) - 1}px`
    return `${inputs.offsetX} ${fixedOffsetY} ${fixedBlur} ${spread2} ${color(1.0)}`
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
 * The shadow scale for one mode of `themeState` (defaults to `themeState.currentMode`).
 */
export function getShadowMap(
  themeState: ThemeState,
  mode: ThemeMode = themeState.currentMode
): ShadowMap {
  return getModeShadowMap(themeState.finish.shadows, mode)
}

/**
 * The six shadow parameters as numbers (lengths in px, whichever unit they
 * were stored in) for editor controls. Falls back per-field to the mode's
 * baseline defaults when `scale` is `undefined`.
 */
export function getShadowParams(
  scale: CustomShadowScale | undefined,
  mode: ThemeMode = "light"
): {
  color: string
  opacity: number
  blur: number
  spread: number
  offsetX: number
  offsetY: number
} {
  const inputs = resolveModeShadowInputs(scale, mode)
  const defaultOpacity = parseFloat(DEFAULT_CUSTOM_SHADOW_SCALE[mode].opacity)
  const opacity = parseFloat(inputs.opacity)
  return {
    color: inputs.color || DEFAULT_SHADOW_NUMERIC.color,
    opacity: Number.isFinite(opacity) ? opacity : defaultOpacity,
    blur: parseLength(inputs.blur, "px", DEFAULT_SHADOW_NUMERIC.blur),
    spread: parseLength(inputs.spread, "px", DEFAULT_SHADOW_NUMERIC.spread),
    offsetX: parseLength(inputs.offsetX, "px", DEFAULT_SHADOW_NUMERIC.offsetX),
    offsetY: parseLength(inputs.offsetY, "px", DEFAULT_SHADOW_NUMERIC.offsetY),
  }
}

/** Lookup one shadow CSS alias input value from resolved per-mode shadow inputs. */
export function shadowInputValue(
  inputs: ReturnType<typeof resolveModeShadowInputs>,
  key: (typeof SHADOW_CSS_ALIASES)[number][1]
): string {
  switch (key) {
    case "shadow-offset-x":
      return inputs.offsetX
    case "shadow-offset-y":
      return inputs.offsetY
    case "shadow-blur":
      return inputs.blur
    case "shadow-spread":
      return inputs.spread
    case "shadow-opacity":
      return inputs.opacity
    case "shadow-color":
      return inputs.color
  }
}
