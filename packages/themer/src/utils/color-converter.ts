// Colour-string helpers on top of culori: format, parse, compare and adjust
// CSS colours. Everything takes colour text and never throws; a colour culori
// cannot parse comes back unchanged, or as null, false or the documented
// fallback (see each function). The export formats (colorFormatter) and the
// HSL adjustment keep a colour's alpha; the comparison and colour-input
// helpers ignore it.
//
// Callers: export (theme-generator.ts) and the shadow scale (shadows.ts)
// format colours; the HSL control stores adjustColorByHsl's hex output
// (hsl-adjust.ts). Applying a theme writes stored colours verbatim
// (apply-theme.ts); only the computed shadow scale passes through here.
//
// See: packages/themer/ARCHITECTURE.md ("Color System")
import * as culori from "culori"
import type { ColorFormat, TailwindVersion } from "../types"
import { isProduction } from "./is-production"
import { formatCssNumber } from "./length"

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
    const hsl = culori.converter("hsl")(parsed)
    return hsl ? formatHslChannels(hsl) : color
  } catch (error) {
    console.error(`[themercn] Error converting color: ${color}`, error)
    return color
  }
}

/**
 * Format a colour as hsl, rgb, hex or oklch. An unparseable colour is returned
 * unchanged (with a console warning in development). With `tailwindVersion`
 * "3", hsl is the bare channel triple `H S% L%` that Tailwind 3 wraps in
 * `hsl(...)`.
 */
export function colorFormatter(
  color: string,
  format: ColorFormat = "hsl",
  tailwindVersion: TailwindVersion = "4"
): string {
  try {
    const parsed = parseColorOrWarn(color)
    if (!parsed) return color

    switch (format) {
      case "hsl": {
        const hsl = culori.converter("hsl")(parsed)
        if (!hsl) return color

        if (tailwindVersion === "3") {
          return formatHslChannels(hsl)
        }

        return formatHsl(hsl)
      }

      case "rgb": {
        return culori.formatRgb(parsed) ?? color
      }

      case "hex": {
        return formatHexWithAlpha(parsed) ?? color
      }

      case "oklch": {
        const oklch = culori.converter("oklch")(parsed)
        if (!oklch) return color
        return formatOklch(oklch)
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
 * Normalised form for comparing two colour strings: lower-case hex for any
 * parseable colour (so `#FFF`, `rgb(255 255 255)` and `oklch(1 0 0)` agree),
 * `transparent` kept apart from black, the trimmed text otherwise.
 */
export function normalizeColorForCompare(color: string): string {
  const trimmed = color.trim().toLowerCase()
  if (trimmed === "transparent") return trimmed
  try {
    const parsed = culori.parse(trimmed)
    return (parsed && culori.formatHex(parsed)) || trimmed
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
    const hsl = culori.converter("hsl")(color)
    if (!hsl || hsl.s === undefined || hsl.l === undefined) {
      return color
    }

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
