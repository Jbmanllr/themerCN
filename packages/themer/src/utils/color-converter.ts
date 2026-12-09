// Colour-string helpers on top of culori: format, parse, compare and adjust
// CSS colours. Everything takes colour text and never throws; a colour culori
// cannot parse comes back unchanged, or as null, false or the documented
// fallback (see each function). The export formats (colorFormatter),
// alpha-preserving comparison (normalizeColorForCompare) and HSL adjustment
// keep a colour's alpha; `<input type="color">` drops it.
//
// Callers: export (theme-generator.ts, registry-item-generator.ts) and the
// shadow scale (shadows.ts) format colours; the HSL control stores
// adjustColorByHsl's hex output (hsl-adjust.ts). Applying a theme writes stored
// colours verbatim (apply-theme.ts); only the computed shadow scale passes
// through here.
//
// See: packages/themer/ARCHITECTURE.md ("Color System")
import * as culori from "culori"
import type { ColorFormat } from "../types"
import { isProduction } from "./is-production"
import { formatCssNumber } from "./length"

const toHsl = culori.converter("hsl")
const toOklch = culori.converter("oklch")
const toRgb = culori.converter("rgb")
const isInRgbGamut = culori.inGamut("rgb")

// ~0.5 / 255: absorbs 4-decimal OKLCH/HSL rounding jitter on sRGB edges
// (e.g. `#e7000b` -> `oklch(0.583 0.2387 28.4765)`) without collapsing real
// out-of-sRGB wide-gamut P3 colours.
const SRGB_ROUNDING_EPSILON = 0.002

function isNearlyInRgbGamut(parsed: culori.Color): boolean {
  if (isInRgbGamut(parsed)) return true
  const rgb = toRgb(parsed)
  if (!rgb) return false
  return (
    rgb.r >= -SRGB_ROUNDING_EPSILON &&
    rgb.r <= 1 + SRGB_ROUNDING_EPSILON &&
    rgb.g >= -SRGB_ROUNDING_EPSILON &&
    rgb.g <= 1 + SRGB_ROUNDING_EPSILON &&
    rgb.b >= -SRGB_ROUNDING_EPSILON &&
    rgb.b <= 1 + SRGB_ROUNDING_EPSILON
  )
}

function clampUnit(value: number | undefined): number {
  if (value === undefined || !Number.isFinite(value)) return 0
  return Math.min(1, Math.max(0, value))
}

function toClampedHsl(
  parsed: culori.Color
): { h?: number; s: number; l: number; alpha?: number } | undefined {
  const mapped = culori.clampChroma(parsed, "oklch") ?? parsed
  const hsl = toHsl(mapped)
  if (!hsl) return undefined
  return {
    h: hsl.h,
    s: clampUnit(hsl.s),
    l: clampUnit(hsl.l),
    alpha: hsl.alpha,
  }
}

function alphaSuffix(alpha: number | undefined): string {
  return alpha === undefined || alpha >= 1
    ? ""
    : ` / ${formatCssNumber(Math.max(0, alpha))}`
}

function formatHslChannels(hsl: {
  h?: number
  s?: number
  l?: number
}): string {
  const h = formatCssNumber(hsl.h ?? 0)
  const s = formatCssNumber((hsl.s ?? 0) * 100)
  const l = formatCssNumber((hsl.l ?? 0) * 100)
  return `${h} ${s}% ${l}%`
}

function formatHsl(hsl: {
  h?: number
  s?: number
  l?: number
  alpha?: number
}): string {
  return `hsl(${formatHslChannels(hsl)}${alphaSuffix(hsl.alpha)})`
}

function formatOklch(oklch: {
  l?: number
  c?: number
  h?: number
  alpha?: number
}): string {
  const l = formatCssNumber(oklch.l ?? 0)
  const c = formatCssNumber(oklch.c ?? 0)
  const h = formatCssNumber(oklch.h ?? 0)
  return `oklch(${l} ${c} ${h}${alphaSuffix(oklch.alpha)})`
}

function formatHexWithAlpha(color: culori.Color): string | undefined {
  const alpha = color.alpha
  return alpha !== undefined && alpha < 1
    ? culori.formatHex8(color)
    : culori.formatHex(color)
}

function parseColorOrWarn(color: string): culori.Color | null {
  const parsed = culori.parse(color)
  if (!parsed) {
    // A Theme may hold any CSS colour (`var(--brand)`, `color-mix(…)`), so
    // this is no error: it tells the developer the value is kept as written.
    if (!isProduction()) console.warn(`[themercn] Invalid color: ${color}`)
    return null
  }
  return parsed
}

/**
 * Format a colour as space-separated HSL channels (`H S% L%`, alpha stripped)
 * for CSS Color 4 syntax such as `hsl(H S% L% / alpha)`. Returns unparseable
 * colours unchanged (with a console warning in development).
 */
export function colorToHslChannels(color: string): string {
  try {
    const parsed = parseColorOrWarn(color)
    if (!parsed) return color
    const hsl = toClampedHsl(parsed)
    return hsl ? formatHslChannels(hsl) : color
  } catch (error) {
    console.error(`[themercn] Error converting color: ${color}`, error)
    return color
  }
}

/**
 * Format a colour as hsl, rgb, hex or oklch (Tailwind v4 syntax). An
 * unparseable colour is returned unchanged (with a console warning in
 * development).
 */
export function colorFormatter(
  color: string,
  format: ColorFormat = "hsl"
): string {
  try {
    const parsed = parseColorOrWarn(color)
    if (!parsed) return color

    switch (format) {
      case "hsl": {
        const hsl = toClampedHsl(parsed)
        return hsl ? formatHsl(hsl) : color
      }

      case "rgb": {
        return culori.formatRgb(parsed) ?? color
      }

      case "hex": {
        return formatHexWithAlpha(parsed) ?? color
      }

      case "oklch": {
        const oklch = culori.converter("oklch")(parsed)
        return oklch ? formatOklch(oklch) : color
      }

      default:
        return color
    }
  } catch (error) {
    console.error(`[themercn] Error converting color: ${color}`, error)
    return color
  }
}

export function isValidColor(color: string): boolean {
  try {
    return culori.parse(color) !== undefined
  } catch {
    return false
  }
}

/**
 * Normalised form for comparing two colour strings while preserving sub-percent
 * alpha precision and wide-gamut P3/OKLCH distinctions:
 * - In-sRGB colours normalize to lower-case `#rrggbb` (plus ` / <alpha>` at
 *   4-decimal precision when `alpha < 1`), so `oklch(1 0 0 / 10%)` equals
 *   `rgb(255 255 255 / 0.1)` while staying distinct from `oklch(1 0 0 / 10.1%)`.
 * - Out-of-sRGB-gamut colours normalize via OKLCH so distinct wide-gamut P3
 *   colours never collapse to the same clamped hex.
 * - `transparent` stays apart from black, and unparseable CSS strings normalize
 *   to trimmed lower-case text.
 */
export function normalizeColorForCompare(color: string): string {
  const trimmed = color.trim().toLowerCase()
  if (trimmed === "transparent") return trimmed
  try {
    const parsed = culori.parse(trimmed)
    if (!parsed) return trimmed
    if (isNearlyInRgbGamut(parsed)) {
      const hex = culori.formatHex(parsed)
      if (!hex) return trimmed
      return `${hex}${alphaSuffix(parsed.alpha)}`
    }
    const oklch = toOklch(parsed)
    return oklch ? formatOklch(oklch) : trimmed
  } catch {
    return trimmed
  }
}

/**
 * Value for an `<input type="color">`, which only accepts `#rrggbb`: any
 * valid colour converted to hex for display; black when it cannot parse.
 * Display only: the stored value keeps its own format.
 */
export function toColorInputValue(color: string): string {
  try {
    const parsed = culori.parse(color.trim())
    return (parsed && culori.formatHex(parsed)) || "#000000"
  } catch {
    return "#000000"
  }
}

/**
 * Shift hue by `hueShift` degrees (wraps to 0-360) and scale saturation and
 * lightness by multipliers, in HSL. Returns `#rrggbb`, or `#rrggbbaa` when the
 * colour is translucent, or the input unchanged when it cannot be parsed. An
 * achromatic colour (undefined hue) is treated as hue 0.
 */
export function adjustColorByHsl(
  color: string,
  hueShift: number,
  saturationScale: number,
  lightnessScale: number
): string {
  try {
    const parsed = culori.parse(color)
    if (!parsed) return color
    const hsl = toClampedHsl(parsed)
    if (!hsl) return color

    const h = hsl.h ?? 0

    // Lightness keeps a 10% floor so a dimming adjustment cannot crush
    // colours to black, but a colour already darker than the floor (pure
    // black included) is never lifted by it.
    const lightnessFloor = Math.min(0.1, hsl.l)
    const adjustedHsl = {
      mode: "hsl" as const,
      h: (((h + hueShift) % 360) + 360) % 360,
      s: Math.min(1, Math.max(0, hsl.s * saturationScale)),
      l: Math.min(1, Math.max(lightnessFloor, hsl.l * lightnessScale)),
      alpha: hsl.alpha,
    }

    return formatHexWithAlpha(adjustedHsl) ?? color
  } catch {
    return color
  }
}
