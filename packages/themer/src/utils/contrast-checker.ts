// Gamut-safe 29-pair WCAG 2.2 AA/AAA + SC 1.4.11 contrast engine, advisory
// beta APCA 0.0.98G-4g metrics, and 1-click OKLCH Auto-Fix / Fix All.
//
// Contract:
// - Pure `utils` layer module importing only `config`, `types`, and sibling
//   `utils` (ADR 0003).
// - Converts every colour via CSS Color 4 `clampChroma` + 3-layer Porter-Duff
//   `source-over` sRGB compositing so translucent and out-of-gamut OKLCH tokens
//   produce accurate WCAG 2.2 and APCA figures.
// - Numerically resolves `color-mix(in oklab, ...)` surfaces (`--surface-well`,
//   `--surface-tray`) mirroring `utils/derive-surface.ts`.
// - Deduplicates colour parses per evaluation via `ColorParseCache` (zero
//   `JSON.stringify`, zero redundant `culori.parse` calls).
// - APCA `Lc` is strictly advisory beta (ADR 0005); normative pass/fail and
//   Auto-Fix targets follow WCAG 2.2 (SC 1.4.3, 1.4.6, 1.4.11, 2.4.13).

import * as culori from "culori"
import { WCAG_CONTRAST } from "../config/constants"
import type {
  ContrastAutoFixResult,
  ContrastFixAllResult,
  ContrastLevel,
  ContrastPairSpec,
  ContrastResult,
  ContrastSeverityTier,
  FieldFill,
  Material,
  SrgbTuple,
  ThemeColorTokens,
  ThemeMode,
  WCAGLevel,
} from "../types"
import { classifyApcaBand, computeApcaLc, formatApcaLc } from "./apca"
import { isYellowInkOklch } from "./derive-surface"
import { isProduction } from "./is-production"

export type { WCAGLevel, ContrastResult }

const toRgb = culori.converter("rgb")
const toOklch = culori.converter("oklch")
const toOklab = culori.converter("oklab")

const WHITE_RGB: SrgbTuple = Object.freeze({ r: 1, g: 1, b: 1 })
const BLACK_RGB: SrgbTuple = Object.freeze({ r: 0, g: 0, b: 0 })

/** Parsed, gamut-clamped colour record cached per unique CSS colour string. */
export interface ParsedColorEntry {
  readonly valid: boolean
  readonly rgb: SrgbTuple
  readonly alpha: number
  readonly oklch: { readonly l: number; readonly c: number; readonly h: number }
}

/** Per-evaluation unique-colour parse cache avoiding duplicate `culori.parse` calls. */
export type ColorParseCache = Map<string, ParsedColorEntry>

/** Create a fresh per-evaluation unique-colour parse map. */
export function createColorParseCache(): ColorParseCache {
  return new Map<string, ParsedColorEntry>()
}

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0
  return value < 0 ? 0 : value > 1 ? 1 : value
}

/** Porter-Duff `source-over` alpha compositing in sRGB `[0, 1]`. */
function compositeRgb(fg: SrgbTuple, alpha: number, bg: SrgbTuple): SrgbTuple {
  const a = clamp01(alpha)
  if (a >= 1) {
    return { r: clamp01(fg.r), g: clamp01(fg.g), b: clamp01(fg.b) }
  }
  const inv = 1 - a
  return {
    r: clamp01(a * fg.r + inv * bg.r),
    g: clamp01(a * fg.g + inv * bg.g),
    b: clamp01(a * fg.b + inv * bg.b),
  }
}

/**
 * Parse a CSS colour string once per evaluation cache, CSS-Color-4 gamut-map
 * out-of-gamut OKLCH/P3 values into sRGB via `culori.clampChroma`, and retain
 * alpha for Porter-Duff compositing. Unparseable inputs fall back to opaque
 * black with a development-only `[themercn]` warning.
 */
export function parseColorCached(
  color: string,
  cache?: ColorParseCache
): ParsedColorEntry {
  const trimmed = color.trim()
  const existing = cache?.get(trimmed)
  if (existing) return existing

  let entry: ParsedColorEntry
  try {
    const parsed = culori.parse(trimmed)
    if (!parsed) {
      if (!isProduction()) console.warn(`[themercn] Invalid color: ${color}`)
      entry = {
        valid: false,
        rgb: BLACK_RGB,
        alpha: 1,
        oklch: { l: 0, c: 0, h: 0 },
      }
    } else {
      const alpha = clamp01(parsed.alpha ?? 1)
      const clamped = culori.clampChroma(parsed, "oklch", "rgb")
      const rgb = toRgb(clamped)
      const lch = toOklch(clamped)
      entry = {
        valid: true,
        rgb: {
          r: clamp01(rgb.r),
          g: clamp01(rgb.g),
          b: clamp01(rgb.b),
        },
        alpha,
        oklch: {
          l: clamp01(lch?.l ?? 0),
          c: Math.max(0, lch?.c ?? 0),
          h: Number.isFinite(lch?.h) ? ((lch!.h! % 360) + 360) % 360 : 0,
        },
      }
    }
  } catch (error) {
    console.error(`[themercn] Error parsing color: ${color}`, error)
    entry = {
      valid: false,
      rgb: BLACK_RGB,
      alpha: 1,
      oklch: { l: 0, c: 0, h: 0 },
    }
  }

  cache?.set(trimmed, entry)
  return entry
}

/**
 * Parse, gamut-map into sRGB via `culori.clampChroma`, and Porter-Duff
 * `source-over` composite `color` over `backdrop`.
 */
export function resolveToCompositedSrgb(
  color: string,
  backdrop: SrgbTuple,
  cache?: ColorParseCache
): { readonly rgb: SrgbTuple; readonly valid: boolean } {
  const parsed = parseColorCached(color, cache)
  if (!parsed.valid) return { rgb: BLACK_RGB, valid: false }
  return {
    rgb: compositeRgb(parsed.rgb, parsed.alpha, backdrop),
    valid: true,
  }
}

/** Compute the WCAG 2.2 contrast ratio (`1`–`21`) between two composited sRGB colours. */
export function wcagContrastRatio(fg: SrgbTuple, bg: SrgbTuple): number {
  return culori.wcagContrast(
    { mode: "rgb", r: fg.r, g: fg.g, b: fg.b },
    { mode: "rgb", r: bg.r, g: bg.g, b: bg.b }
  )
}

/** Convert a composited sRGB colour to OKLCH lightness/chroma/hue. */
export function srgbToOklch(rgb: SrgbTuple): {
  readonly l: number
  readonly c: number
  readonly h: number
} {
  const lch = toOklch({ mode: "rgb", r: rgb.r, g: rgb.g, b: rgb.b })
  return {
    l: clamp01(lch?.l ?? 0),
    c: Math.max(0, lch?.c ?? 0),
    h: Number.isFinite(lch?.h) ? ((lch!.h! % 360) + 360) % 360 : 0,
  }
}

/** Mix two opaque sRGB colours in OKLab space (`pct1` in `[0, 100]`), mirroring CSS `color-mix(in oklab, c1 pct1%, c2)`. */
function mixSrgbInOklab(c1: SrgbTuple, pct1: number, c2: SrgbTuple): SrgbTuple {
  const lab1 = toOklab({ mode: "rgb", r: c1.r, g: c1.g, b: c1.b })
  const lab2 = toOklab({ mode: "rgb", r: c2.r, g: c2.g, b: c2.b })
  const t = clamp01(pct1 / 100)
  const mixed = culori.clampChroma(
    {
      mode: "oklab",
      l: lab1.l * t + lab2.l * (1 - t),
      a: (lab1.a ?? 0) * t + (lab2.a ?? 0) * (1 - t),
      b: (lab1.b ?? 0) * t + (lab2.b ?? 0) * (1 - t),
    },
    "oklch",
    "rgb"
  )
  const rgb = toRgb(mixed)
  return { r: clamp01(rgb.r), g: clamp01(rgb.g), b: clamp01(rgb.b) }
}

/** Format an sRGB tuple as `#rrggbb` for swatch previews of derived surfaces. */
function srgbToHex(rgb: SrgbTuple): string {
  return culori.formatHex({ mode: "rgb", r: rgb.r, g: rgb.g, b: rgb.b })
}

/**
 * Numerically resolve `--surface-tray` and `--surface-well` in OKLab space,
 * mirroring the exact `color-mix(in oklab, ...)` expressions emitted by
 * `utils/derive-surface.ts`.
 */
export function resolveDerivedSurfaces(
  styles: Partial<Record<string, string>>,
  mode: ThemeMode,
  material: Material = "opaque",
  cache?: ColorParseCache
): {
  readonly canvasRgb: SrgbTuple
  readonly cardRgb: SrgbTuple | null
  readonly trayRgb: SrgbTuple | null
  readonly wellRgb: SrgbTuple | null
} {
  const modeBase = mode === "dark" ? BLACK_RGB : WHITE_RGB
  const bgRaw = styles.background
  const canvasRgb = bgRaw
    ? resolveToCompositedSrgb(bgRaw, modeBase, cache).rgb
    : modeBase

  const cardRaw = styles.card
  const cardRgb = cardRaw
    ? resolveToCompositedSrgb(cardRaw, canvasRgb, cache).rgb
    : null

  const fgRaw = styles.foreground
  const fgRgb = fgRaw
    ? resolveToCompositedSrgb(fgRaw, canvasRgb, cache).rgb
    : null

  let trayRgb: SrgbTuple | null = null
  let wellRgb: SrgbTuple | null = null

  if (bgRaw) {
    if (mode === "light") {
      if (material === "opaque") {
        trayRgb = fgRgb ? mixSrgbInOklab(canvasRgb, 93, fgRgb) : null
      } else {
        trayRgb = cardRgb ? compositeRgb(cardRgb, 0.72, canvasRgb) : null
      }
      wellRgb = fgRgb ? mixSrgbInOklab(canvasRgb, 94, fgRgb) : null
    } else {
      if (material === "opaque") {
        trayRgb = mixSrgbInOklab(canvasRgb, 82, BLACK_RGB)
      } else {
        trayRgb = cardRgb ? compositeRgb(cardRgb, 0.74, canvasRgb) : null
      }
      wellRgb = mixSrgbInOklab(canvasRgb, 78, BLACK_RGB)
    }
  }

  return { canvasRgb, cardRgb, trayRgb, wellRgb }
}

/** Whether an OKLCH colour sits in the bright yellow/lime ink-inversion band (Law 4). */
export function isYellowInkBand(lch: {
  readonly l: number
  readonly c: number
  readonly h: number
}): boolean {
  return isYellowInkOklch(lch.l, lch.c, lch.h)
}

/** A ratio as shown in the Guardrails UI: two decimals, e.g. `4.50:1`. */
export function formatContrastRatio(ratio: number): string {
  return `${ratio.toFixed(2)}:1`
}

/** Complete 29-pair WCAG 2.2 contrast catalog (`21` text + `8` SC 1.4.11 non-text). */
export const CONTRAST_PAIR_CATALOG: readonly ContrastPairSpec[] = [
  // --- 21 Text pairs (WCAG 2.2 SC 1.4.3 / SC 1.4.6) ---
  {
    id: "fg/bg",
    fg: "foreground",
    bg: "background",
    bgKind: "token",
    label: "Text on Background",
    category: "text",
    autoFixTarget: "foreground",
    apcaTargetStandard: 75,
    apcaTargetHigh: 90,
  },
  {
    id: "card-fg/card",
    fg: "card-foreground",
    bg: "card",
    bgKind: "token",
    label: "Card Text",
    group: "Surfaces",
    category: "text",
    autoFixTarget: "card-foreground",
    apcaTargetStandard: 75,
    apcaTargetHigh: 90,
  },
  {
    id: "popover-fg/popover",
    fg: "popover-foreground",
    bg: "popover",
    bgKind: "token",
    label: "Popover Text",
    group: "Surfaces",
    category: "text",
    autoFixTarget: "popover-foreground",
    apcaTargetStandard: 75,
    apcaTargetHigh: 90,
  },
  {
    id: "primary-fg/primary",
    fg: "primary-foreground",
    bg: "primary",
    bgKind: "token",
    label: "Primary Button Text",
    group: "Actions",
    category: "text",
    autoFixTarget: "primary-foreground",
    apcaTargetStandard: 60,
    apcaTargetHigh: 75,
  },
  {
    id: "secondary-fg/secondary",
    fg: "secondary-foreground",
    bg: "secondary",
    bgKind: "token",
    label: "Secondary Button Text",
    group: "Actions",
    category: "text",
    autoFixTarget: "secondary-foreground",
    apcaTargetStandard: 60,
    apcaTargetHigh: 75,
  },
  {
    id: "accent-fg/accent",
    fg: "accent-foreground",
    bg: "accent",
    bgKind: "token",
    label: "Accent Text",
    group: "Actions",
    category: "text",
    autoFixTarget: "accent-foreground",
    apcaTargetStandard: 60,
    apcaTargetHigh: 75,
  },
  {
    id: "primary/bg",
    fg: "primary",
    bg: "background",
    bgKind: "token",
    label: "Primary Link on Background",
    group: "Actions",
    category: "text",
    autoFixTarget: "primary",
    apcaTargetStandard: 60,
    apcaTargetHigh: 75,
  },
  {
    id: "primary/card",
    fg: "primary",
    bg: "card",
    bgKind: "token",
    label: "Primary Link on Card",
    group: "Actions",
    category: "text",
    autoFixTarget: "primary",
    apcaTargetStandard: 60,
    apcaTargetHigh: 75,
  },
  {
    id: "muted-fg/muted",
    fg: "muted-foreground",
    bg: "muted",
    bgKind: "token",
    label: "Muted Text on Muted",
    group: "Muted",
    category: "text",
    autoFixTarget: "muted-foreground",
    apcaTargetStandard: 45,
    apcaTargetHigh: 60,
  },
  {
    id: "muted-fg/bg",
    fg: "muted-foreground",
    bg: "background",
    bgKind: "token",
    label: "Muted Text on Background",
    group: "Muted",
    category: "text",
    autoFixTarget: "muted-foreground",
    apcaTargetStandard: 45,
    apcaTargetHigh: 60,
  },
  {
    id: "muted-fg/card",
    fg: "muted-foreground",
    bg: "card",
    bgKind: "token",
    label: "Muted Text on Card",
    group: "Muted",
    category: "text",
    autoFixTarget: "muted-foreground",
    apcaTargetStandard: 45,
    apcaTargetHigh: 60,
  },
  {
    id: "muted-fg/popover",
    fg: "muted-foreground",
    bg: "popover",
    bgKind: "token",
    label: "Muted Text on Popover",
    group: "Muted",
    category: "text",
    autoFixTarget: "muted-foreground",
    apcaTargetStandard: 45,
    apcaTargetHigh: 60,
  },
  {
    id: "muted-fg/well",
    fg: "muted-foreground",
    bg: "--surface-well",
    bgKind: "well",
    label: "Muted Text in Well",
    group: "Muted",
    category: "text",
    autoFixTarget: "muted-foreground",
    apcaTargetStandard: 45,
    apcaTargetHigh: 60,
  },
  {
    id: "destructive-fg/destructive",
    fg: "destructive-foreground",
    bg: "destructive",
    bgKind: "token",
    label: "Destructive Solid Button",
    group: "Destructive",
    category: "text",
    autoFixTarget: "destructive-foreground",
    apcaTargetStandard: 60,
    apcaTargetHigh: 75,
  },
  {
    id: "destructive/bg",
    fg: "destructive",
    bg: "background",
    bgKind: "token",
    label: "Destructive Text on Background",
    group: "Destructive",
    category: "text",
    autoFixTarget: "destructive",
    apcaTargetStandard: 60,
    apcaTargetHigh: 75,
  },
  {
    id: "destructive/card",
    fg: "destructive",
    bg: "card",
    bgKind: "token",
    label: "Destructive Text on Card",
    group: "Destructive",
    category: "text",
    autoFixTarget: "destructive",
    apcaTargetStandard: 60,
    apcaTargetHigh: 75,
  },
  {
    id: "destructive/popover",
    fg: "destructive",
    bg: "popover",
    bgKind: "token",
    label: "Destructive Text on Popover",
    group: "Destructive",
    category: "text",
    autoFixTarget: "destructive",
    apcaTargetStandard: 60,
    apcaTargetHigh: 75,
  },
  {
    id: "destructive/tint",
    fg: "destructive",
    bg: "destructive-tint",
    bgKind: "destructive-tint",
    label: "Destructive Button / Badge",
    group: "Destructive",
    category: "text",
    autoFixTarget: "destructive",
    apcaTargetStandard: 60,
    apcaTargetHigh: 75,
  },
  {
    id: "sidebar-fg/sidebar",
    fg: "sidebar-foreground",
    bg: "sidebar",
    bgKind: "token",
    label: "Sidebar Text",
    group: "Sidebar",
    category: "text",
    autoFixTarget: "sidebar-foreground",
    apcaTargetStandard: 75,
    apcaTargetHigh: 90,
  },
  {
    id: "sidebar-primary-fg/sidebar-primary",
    fg: "sidebar-primary-foreground",
    bg: "sidebar-primary",
    bgKind: "token",
    label: "Sidebar Primary Text",
    group: "Sidebar",
    category: "text",
    autoFixTarget: "sidebar-primary-foreground",
    apcaTargetStandard: 60,
    apcaTargetHigh: 75,
  },
  {
    id: "sidebar-accent-fg/sidebar-accent",
    fg: "sidebar-accent-foreground",
    bg: "sidebar-accent",
    bgKind: "token",
    label: "Sidebar Accent Text",
    group: "Sidebar",
    category: "text",
    autoFixTarget: "sidebar-accent-foreground",
    apcaTargetStandard: 60,
    apcaTargetHigh: 75,
  },

  // --- 8 Non-Text UI pairs (WCAG 2.2 SC 1.4.11 + SC 2.4.13) ---
  {
    id: "ring/bg",
    fg: "ring",
    bg: "background",
    bgKind: "token",
    label: "Focus Ring on Background",
    group: "Focus (SC 1.4.11)",
    category: "non-text",
    autoFixTarget: "ring",
    apcaTargetStandard: 30,
    apcaTargetHigh: 45,
  },
  {
    id: "ring/card",
    fg: "ring",
    bg: "card",
    bgKind: "token",
    label: "Focus Ring on Card",
    group: "Focus (SC 1.4.11)",
    category: "non-text",
    autoFixTarget: "ring",
    apcaTargetStandard: 30,
    apcaTargetHigh: 45,
  },
  {
    id: "sidebar-ring/sidebar",
    fg: "sidebar-ring",
    bg: "sidebar",
    bgKind: "token",
    label: "Sidebar Focus Ring",
    group: "Sidebar (SC 1.4.11)",
    category: "non-text",
    autoFixTarget: "sidebar-ring",
    apcaTargetStandard: 30,
    apcaTargetHigh: 45,
  },
  {
    id: "input/bg",
    fg: "input",
    bg: "background",
    bgKind: "token",
    label: "Field Boundary on Background",
    group: "Inputs (SC 1.4.11)",
    category: "non-text",
    autoFixTarget: "input",
    apcaTargetStandard: 30,
    apcaTargetHigh: 30,
  },
  {
    id: "input/card",
    fg: "input",
    bg: "card",
    bgKind: "token",
    label: "Field Boundary on Card",
    group: "Inputs (SC 1.4.11)",
    category: "non-text",
    autoFixTarget: "input",
    apcaTargetStandard: 30,
    apcaTargetHigh: 30,
  },
  {
    id: "border/bg",
    fg: "border",
    bg: "background",
    bgKind: "token",
    label: "Container Border on Background",
    group: "Dividers (Info)",
    category: "non-text",
    autoFixTarget: "border",
    apcaTargetStandard: 15,
    apcaTargetHigh: 30,
  },
  {
    id: "border/card",
    fg: "border",
    bg: "card",
    bgKind: "token",
    label: "Internal Divider on Card",
    group: "Dividers (Info)",
    category: "non-text",
    autoFixTarget: "border",
    apcaTargetStandard: 15,
    apcaTargetHigh: 30,
  },
  {
    id: "sidebar-border/sidebar",
    fg: "sidebar-border",
    bg: "sidebar",
    bgKind: "token",
    label: "Sidebar Divider",
    group: "Sidebar (Info)",
    category: "non-text",
    autoFixTarget: "sidebar-border",
    apcaTargetStandard: 15,
    apcaTargetHigh: 30,
  },
] as const

/** Options controlling WCAG 2.2 + SC 1.4.11 contrast evaluation. */
export interface CheckThemeContrastOptions {
  /** Active Color mode (governs canvas fallback, dark tints, and well math). */
  readonly mode?: ThemeMode
  /** Active Contrast Level axis (`high` upgrades text floor to AAA `7:1` and promotes inputs). */
  readonly contrastLevel?: ContrastLevel
  /** Active Field Fill axis (`ghost` makes `input/*` informational; `filled` evaluates 50% fill). */
  readonly fieldFill?: FieldFill
  /** Active Material (used for tray/well surface resolution). */
  readonly material?: Material
  /** Optional shared per-evaluation unique-colour parse cache. */
  readonly parseCache?: ColorParseCache
}

function resolveTier(
  pair: ContrastPairSpec,
  contrastLevel: ContrastLevel,
  fieldFill: FieldFill
): ContrastSeverityTier {
  if (pair.category === "text") return "required"
  if (
    pair.id === "ring/bg" ||
    pair.id === "ring/card" ||
    pair.id === "sidebar-ring/sidebar"
  ) {
    return "required"
  }
  if (pair.id === "input/bg" || pair.id === "input/card") {
    if (contrastLevel === "high") return "required"
    return fieldFill === "ghost" ? "informational" : "advisory"
  }
  // Decorative / structural dividers (`border/*`, `sidebar-border/*`).
  return contrastLevel === "high" ? "advisory" : "informational"
}

function gradeWcag(
  ratio: number,
  category: ContrastPairSpec["category"],
  contrastLevel: ContrastLevel
): {
  readonly threshold: number
  readonly level: WCAGLevel
  readonly passes: boolean
} {
  if (category === "non-text") {
    const threshold = WCAG_CONTRAST.SC_1411_NON_TEXT
    return {
      threshold,
      level: ratio >= threshold ? "AA UI" : "Fail",
      passes: ratio >= threshold,
    }
  }

  const threshold =
    contrastLevel === "high"
      ? WCAG_CONTRAST.AAA_NORMAL
      : WCAG_CONTRAST.AA_NORMAL
  if (ratio >= WCAG_CONTRAST.AAA_NORMAL) {
    return { threshold, level: "AAA", passes: true }
  }
  if (ratio >= WCAG_CONTRAST.AA_NORMAL) {
    return { threshold, level: "AA", passes: contrastLevel !== "high" }
  }
  if (ratio >= WCAG_CONTRAST.AA_LARGE) {
    return { threshold, level: "AA Large", passes: false }
  }
  return { threshold, level: "Fail", passes: false }
}

/**
 * Evaluate all applicable pairs in the 29-pair WCAG 2.2 + SC 1.4.11 catalog
 * against one Color mode's styles, attaching signed advisory beta APCA `Lc`
 * values. Pairs whose required tokens are absent are skipped cleanly.
 */
export function checkThemeContrast(
  styles: Partial<ThemeColorTokens> | Partial<Record<string, string>>,
  options: CheckThemeContrastOptions = {}
): ContrastResult[] {
  const mode = options.mode ?? "light"
  const contrastLevel = options.contrastLevel ?? "standard"
  const fieldFill = options.fieldFill ?? "outlined"
  const material = options.material ?? "opaque"
  const cache = options.parseCache ?? createColorParseCache()
  const values = styles as Partial<Record<string, string>>

  const { canvasRgb, cardRgb, wellRgb } = resolveDerivedSurfaces(
    values,
    mode,
    material,
    cache
  )

  const canvasValid = values.background
    ? parseColorCached(values.background, cache).valid
    : true
  const cardValid = values.card
    ? parseColorCached(values.card, cache).valid
    : false
  const fgValidForWell = values.foreground
    ? parseColorCached(values.foreground, cache).valid
    : true

  // Mirror `derive-surface.ts`'s Law 4 yellow-ink `--ui-link-color: var(--foreground)`
  // remapping on light mode so `primary/bg` and `primary/card` reflect the
  // effective link colour rendered by the CSS Bridge (`Ink` light).
  const primaryRaw = values.primary
  const primaryParsed = primaryRaw ? parseColorCached(primaryRaw, cache) : null
  const yellowLinkRemap =
    mode === "light" &&
    Boolean(values.foreground) &&
    primaryParsed !== null &&
    primaryParsed.valid &&
    isYellowInkBand(primaryParsed.oklch)

  const results: ContrastResult[] = []

  for (const pair of CONTRAST_PAIR_CATALOG) {
    const rawFg = values[pair.fg]
    if (!rawFg) continue

    let bgRgb: SrgbTuple
    let bgDisplay: string
    let bgValid: boolean

    if (pair.bgKind === "token") {
      const rawBg = values[pair.bg]
      if (!rawBg) continue
      const parsedBg = parseColorCached(rawBg, cache)
      bgValid =
        pair.bg === "background"
          ? parsedBg.valid
          : parsedBg.valid && (parsedBg.alpha >= 1 || canvasValid)
      bgRgb =
        pair.bg === "background"
          ? canvasRgb
          : resolveToCompositedSrgb(rawBg, canvasRgb, cache).rgb
      bgDisplay = rawBg
    } else if (pair.bgKind === "well") {
      if (!wellRgb) continue
      bgValid = canvasValid && (mode === "dark" || fgValidForWell)
      bgRgb = wellRgb
      bgDisplay = srgbToHex(wellRgb)
    } else {
      // Coupled destructive tint: `bg-destructive/10` (light) or `/20` (dark) over `card`.
      if (!cardRgb) continue
      const destParsed = parseColorCached(rawFg, cache)
      const parsedCard = values.card
        ? parseColorCached(values.card, cache)
        : null
      bgValid =
        destParsed.valid &&
        cardValid &&
        ((parsedCard?.alpha ?? 1) >= 1 || canvasValid)
      const tintAlpha = mode === "dark" ? 0.2 : 0.1
      bgRgb = compositeRgb(
        destParsed.rgb,
        tintAlpha * destParsed.alpha,
        cardRgb
      )
      bgDisplay = srgbToHex(bgRgb)
    }

    const useYellowLinkFg =
      yellowLinkRemap &&
      (pair.id === "primary/bg" || pair.id === "primary/card")
    const effectiveFgRaw = useYellowLinkFg ? values.foreground! : rawFg
    const effectiveAutoFixTarget = useYellowLinkFg
      ? "foreground"
      : pair.autoFixTarget

    const effectiveInputFill50 =
      (pair.id === "input/bg" || pair.id === "input/card") &&
      fieldFill === "filled" &&
      contrastLevel !== "high"

    const parsedFg = parseColorCached(effectiveFgRaw, cache)
    const tier = resolveTier(pair, contrastLevel, fieldFill)
    const apcaTarget =
      contrastLevel === "high" ? pair.apcaTargetHigh : pair.apcaTargetStandard

    if (!parsedFg.valid || !bgValid) {
      const { threshold } = gradeWcag(0, pair.category, contrastLevel)
      results.push({
        id: pair.id,
        fg: pair.fg,
        bg: pair.bg,
        bgKind: pair.bgKind,
        label: pair.label,
        ...(pair.group !== undefined ? { group: pair.group } : {}),
        category: pair.category,
        tier,
        foreground: effectiveFgRaw,
        background: bgDisplay,
        ratio: 0,
        threshold,
        level: "Fail",
        passes: false,
        unresolved: true,
        apcaLc: 0,
        apcaFormatted: "Lc 0",
        apcaBand: "none",
        apcaTarget,
        apcaAdvisoryBelowTarget: false,
        autoFixTarget: effectiveAutoFixTarget,
        ...(effectiveInputFill50 ? { effectiveInputFill50: true } : {}),
        ...(useYellowLinkFg ? { yellowLinkRemapped: true } : {}),
      })
      continue
    }

    const effectiveAlpha = effectiveInputFill50
      ? parsedFg.alpha * 0.5
      : parsedFg.alpha
    const fgRgb = compositeRgb(parsedFg.rgb, effectiveAlpha, bgRgb)

    const ratio = wcagContrastRatio(fgRgb, bgRgb)
    const { threshold, level, passes } = gradeWcag(
      ratio,
      pair.category,
      contrastLevel
    )

    const apcaLc = computeApcaLc(fgRgb, bgRgb)
    const apcaAdvisoryBelowTarget =
      tier !== "informational" && passes && Math.abs(apcaLc) < apcaTarget

    results.push({
      id: pair.id,
      fg: pair.fg,
      bg: pair.bg,
      bgKind: pair.bgKind,
      label: pair.label,
      ...(pair.group !== undefined ? { group: pair.group } : {}),
      category: pair.category,
      tier,
      foreground: effectiveFgRaw,
      background: bgDisplay,
      ratio,
      threshold,
      level,
      passes,
      apcaLc,
      apcaFormatted: formatApcaLc(apcaLc),
      apcaBand: classifyApcaBand(apcaLc),
      apcaTarget,
      apcaAdvisoryBelowTarget,
      autoFixTarget: effectiveAutoFixTarget,
      ...(effectiveInputFill50 ? { effectiveInputFill50: true } : {}),
      ...(useYellowLinkFg ? { yellowLinkRemapped: true } : {}),
    })
  }

  return results
}

// --- 1-Click OKLCH Auto-Fix & Multi-Surface Fix All -------------------------

const AUTO_FIX_SAFETY_MARGIN = 0.05
const DARK_ANTI_HALATION_MAX_L = 0.96
const BINARY_SEARCH_STEPS = 24
const ALPHA_SEARCH_STEPS = 20

const HIGH_EMPHASIS_FG_TOKENS: ReadonlySet<string> = new Set([
  "foreground",
  "card-foreground",
  "popover-foreground",
  "primary-foreground",
  "secondary-foreground",
  "accent-foreground",
  "destructive-foreground",
  "sidebar-foreground",
  "sidebar-primary-foreground",
  "sidebar-accent-foreground",
])

function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals
  return Math.round(value * factor) / factor
}

function formatOklchString(
  l: number,
  c: number,
  h: number,
  alpha: number
): string {
  const lStr = Number(clamp01(l).toFixed(3)).toString()
  const cRounded = Math.max(0, roundTo(c, 4))
  const cStr = Number(cRounded.toFixed(4)).toString()
  const hStr =
    cRounded === 0 ? "0" : Number(roundTo(h, 1).toFixed(1)).toString()
  const aRounded = clamp01(roundTo(alpha, 2))
  if (aRounded < 1) {
    const aStr = Number(aRounded.toFixed(2)).toString()
    return `oklch(${lStr} ${cStr} ${hStr} / ${aStr})`
  }
  return `oklch(${lStr} ${cStr} ${hStr})`
}

function clampOklchToSrgb(
  l: number,
  c: number,
  h: number
): {
  readonly rgb: SrgbTuple
  readonly l: number
  readonly c: number
  readonly h: number
} {
  const clamped = culori.clampChroma(
    { mode: "oklch", l: clamp01(l), c: Math.max(0, c), h },
    "oklch",
    "rgb"
  )
  const rgb = toRgb(clamped)
  const lch = toOklch(clamped)
  return {
    rgb: { r: clamp01(rgb.r), g: clamp01(rgb.g), b: clamp01(rgb.b) },
    l: clamp01(lch?.l ?? l),
    c: Math.max(0, lch?.c ?? 0),
    h: Number.isFinite(lch?.h) ? ((lch!.h! % 360) + 360) % 360 : h,
  }
}

/** Options controlling 1-click OKLCH Auto-Fix and Fix All. */
export interface ContrastAutoFixOptions {
  /** Active Color mode. */
  readonly mode?: ThemeMode
  /** Active Contrast Level (`high` targets `7.0:1` for text). */
  readonly contrastLevel?: ContrastLevel
  /** Active Field Fill (`filled` accounts for 50% opacity on `input/*`). */
  readonly fieldFill?: FieldFill
  /** Active Material (for `--surface-well` resolution). */
  readonly material?: Material
  /** Optional custom normative ratio override (e.g. `1.2` for Law 1 border separation). */
  readonly targetRatioOverride?: number
}

interface CandidateEval {
  readonly l: number
  readonly c: number
  readonly h: number
  readonly alpha: number
  readonly ratio: number
}

function binarySearchL(
  origL: number,
  endL: number,
  alpha: number,
  targetWithMargin: number,
  evalAt: (l: number, a: number) => CandidateEval
): CandidateEval | null {
  const endEval = evalAt(endL, alpha)
  if (endEval.ratio < targetWithMargin) return null

  let lo = origL
  let hi = endL
  let best = endEval
  for (let i = 0; i < BINARY_SEARCH_STEPS; i++) {
    const mid = (lo + hi) / 2
    const candidate = evalAt(mid, alpha)
    if (candidate.ratio >= targetWithMargin) {
      best = candidate
      hi = mid
    } else {
      lo = mid
    }
  }
  return best
}

/**
 * Compute the minimal perceptually faithful OKLCH lightness adjustment on
 * `pair.autoFixTarget` that brings `pair` to its normative WCAG 2.2 target
 * (`+0.05` rounding safety margin), preserving hue, staying inside sRGB gamut,
 * enforcing dark anti-halation (`L <= 0.96`), applying Law 4 yellow/polarity
 * ink snap, and falling back to bumping alpha for translucent tokens.
 */
export function computeContrastAutoFix(
  pair: ContrastPairSpec,
  styles: Partial<ThemeColorTokens> | Partial<Record<string, string>>,
  options: ContrastAutoFixOptions = {}
): ContrastAutoFixResult | null {
  const mode = options.mode ?? "light"
  const contrastLevel = options.contrastLevel ?? "standard"
  const fieldFill = options.fieldFill ?? "outlined"
  const material = options.material ?? "opaque"
  const values = styles as Partial<Record<string, string>>

  const cache = createColorParseCache()
  const primaryRaw = values.primary
  const primaryParsed = primaryRaw ? parseColorCached(primaryRaw, cache) : null
  const useYellowLinkFg =
    mode === "light" &&
    (pair.id === "primary/bg" || pair.id === "primary/card") &&
    Boolean(values.foreground) &&
    primaryParsed !== null &&
    primaryParsed.valid &&
    isYellowInkBand(primaryParsed.oklch)
  const targetToken = useYellowLinkFg ? "foreground" : pair.autoFixTarget

  const rawFg = values[targetToken]
  if (!rawFg) return null

  const parsedFg = parseColorCached(rawFg, cache)
  if (!parsedFg.valid) return null

  const canvasValid = values.background
    ? parseColorCached(values.background, cache).valid
    : true
  const { canvasRgb, cardRgb, wellRgb } = resolveDerivedSurfaces(
    values,
    mode,
    material,
    cache
  )

  let staticBgRgb: SrgbTuple
  if (pair.bgKind === "token") {
    const rawBg = values[pair.bg]
    if (!rawBg) return null
    const parsedBg = parseColorCached(rawBg, cache)
    if (!parsedBg.valid) return null
    if (pair.bg !== "background" && parsedBg.alpha < 1 && !canvasValid) {
      return null
    }
    staticBgRgb =
      pair.bg === "background"
        ? canvasRgb
        : resolveToCompositedSrgb(rawBg, canvasRgb, cache).rgb
  } else if (pair.bgKind === "well") {
    if (!wellRgb || !canvasValid) return null
    if (
      mode === "light" &&
      values.foreground &&
      !parseColorCached(values.foreground, cache).valid
    ) {
      return null
    }
    staticBgRgb = wellRgb
  } else {
    if (!cardRgb) return null
    const parsedCard = values.card ? parseColorCached(values.card, cache) : null
    if (
      !parsedCard ||
      !parsedCard.valid ||
      (parsedCard.alpha < 1 && !canvasValid)
    ) {
      return null
    }
    staticBgRgb = cardRgb
  }

  const isCoupledTint = pair.bgKind === "destructive-tint"
  const tintAlpha = mode === "dark" ? 0.2 : 0.1
  const inputFillMultiplier =
    (pair.id === "input/bg" || pair.id === "input/card") &&
    fieldFill === "filled" &&
    contrastLevel !== "high"
      ? 0.5
      : 1

  const origL = parsedFg.oklch.l
  const origC = parsedFg.oklch.c
  const origH = parsedFg.oklch.h
  const origAlpha = parsedFg.alpha

  const evalAt = (l: number, alpha: number): CandidateEval => {
    const clamped = clampOklchToSrgb(l, origC, origH)
    const effectiveBg = isCoupledTint
      ? compositeRgb(clamped.rgb, tintAlpha * alpha, cardRgb!)
      : staticBgRgb
    const fgComp = compositeRgb(
      clamped.rgb,
      alpha * inputFillMultiplier,
      effectiveBg
    )
    return {
      l: clamped.l,
      c: clamped.c,
      h: clamped.h,
      alpha,
      ratio: wcagContrastRatio(fgComp, effectiveBg),
    }
  }

  const normativeTarget =
    options.targetRatioOverride ??
    (pair.category === "non-text"
      ? WCAG_CONTRAST.SC_1411_NON_TEXT
      : contrastLevel === "high"
        ? WCAG_CONTRAST.AAA_NORMAL
        : WCAG_CONTRAST.AA_NORMAL)
  const targetWithMargin = normativeTarget + AUTO_FIX_SAFETY_MARGIN

  const initialEval = evalAt(origL, origAlpha)
  const bgLch = srgbToOklch(staticBgRgb)
  const bgL = bgLch.l

  const minL = 0
  const maxL =
    pair.category === "text" && bgL < 0.2 ? DARK_ANTI_HALATION_MAX_L : 1.0

  // Step 4: Bidirectional binary search at original alpha.
  let lighter = binarySearchL(origL, maxL, origAlpha, targetWithMargin, evalAt)
  const darker = binarySearchL(origL, minL, origAlpha, targetWithMargin, evalAt)

  // Accessibility beats anti-halation when extreme dark-midground surfaces make L=0.96 insufficient.
  if (!lighter && !darker && maxL < 1.0) {
    lighter = binarySearchL(origL, 1.0, origAlpha, targetWithMargin, evalAt)
  }

  let chosen: CandidateEval
  let reachedTarget: boolean
  let chosenDirection: "lighter" | "darker"

  if (lighter && darker) {
    if (Math.abs(origL - bgL) < 0.02) {
      chosenDirection = bgL >= 0.5 ? "darker" : "lighter"
    } else {
      chosenDirection = origL >= bgL ? "lighter" : "darker"
    }
    chosen = chosenDirection === "lighter" ? lighter : darker
    reachedTarget = true
  } else if (lighter) {
    chosenDirection = "lighter"
    chosen = lighter
    reachedTarget = true
  } else if (darker) {
    chosenDirection = "darker"
    chosen = darker
    reachedTarget = true
  } else if (origAlpha < 1) {
    // Step 5: Alpha-bump fallback pass for translucent foregrounds.
    const atOrigOpaque = evalAt(origL, 1.0)
    const bestOpaqueL =
      atOrigOpaque.ratio >= targetWithMargin
        ? origL
        : evalAt(minL, 1.0).ratio >= evalAt(maxL, 1.0).ratio
          ? minL
          : maxL
    chosenDirection = bestOpaqueL >= origL ? "lighter" : "darker"
    if (evalAt(bestOpaqueL, 1.0).ratio >= targetWithMargin) {
      let loA = origAlpha
      let hiA = 1.0
      let bestA = evalAt(bestOpaqueL, 1.0)
      for (let i = 0; i < ALPHA_SEARCH_STEPS; i++) {
        const midA = (loA + hiA) / 2
        const cand = evalAt(bestOpaqueL, midA)
        if (cand.ratio >= targetWithMargin) {
          bestA = cand
          hiA = midA
        } else {
          loA = midA
        }
      }
      const roundedAlpha = Math.min(1, Math.ceil(bestA.alpha * 100) / 100)
      chosen = evalAt(bestOpaqueL, roundedAlpha)
      reachedTarget = true
    } else {
      const darkEnd = evalAt(minL, 1.0)
      const lightEnd = evalAt(1.0, 1.0)
      chosen = darkEnd.ratio >= lightEnd.ratio ? darkEnd : lightEnd
      chosenDirection = chosen === lightEnd ? "lighter" : "darker"
      reachedTarget = chosen.ratio >= normativeTarget
    }
  } else {
    // Mathematically unreachable (e.g. AAA 7:1 on mid-grey #808080): return best endpoint.
    const darkEnd = evalAt(minL, origAlpha)
    const lightEnd = evalAt(1.0, origAlpha)
    chosen = darkEnd.ratio >= lightEnd.ratio ? darkEnd : lightEnd
    chosenDirection = chosen === lightEnd ? "lighter" : "darker"
    reachedTarget = chosen.ratio >= normativeTarget
  }

  const polarityInverted =
    (origL >= bgL && chosen.l < bgL) || (origL <= bgL && chosen.l > bgL)

  // Step 6b: Law 4 Yellow-Ink & High-Emphasis Polarity-Flip Ink Snap.
  if (
    reachedTarget &&
    polarityInverted &&
    HIGH_EMPHASIS_FG_TOKENS.has(targetToken)
  ) {
    const snapTarget = Math.max(targetWithMargin, 7.05)
    if (chosenDirection === "darker") {
      const crispDark = binarySearchL(
        origL,
        minL,
        chosen.alpha,
        snapTarget,
        evalAt
      )
      if (crispDark) {
        chosen = crispDark
      } else {
        const fallbackDark = evalAt(0.16, chosen.alpha)
        if (fallbackDark.ratio >= targetWithMargin) chosen = fallbackDark
      }
      if (isYellowInkBand(bgLch) && chosen.l > 0.18) {
        const yellowSnap = evalAt(0.18, chosen.alpha)
        if (yellowSnap.ratio >= normativeTarget) chosen = yellowSnap
      }
    } else {
      const crispLight = binarySearchL(
        origL,
        maxL,
        chosen.alpha,
        snapTarget,
        evalAt
      )
      if (crispLight) {
        chosen = crispLight
      } else {
        const fallbackLight = evalAt(Math.min(maxL, 0.96), chosen.alpha)
        if (fallbackLight.ratio >= targetWithMargin) chosen = fallbackLight
      }
      if (chosen.l < Math.min(maxL, 0.95)) {
        const highLight = evalAt(Math.min(maxL, 0.95), chosen.alpha)
        if (highLight.ratio >= normativeTarget) chosen = highLight
      }
    }
  }

  // Step 7: Serialize cleanly and verify post-rounding meets normativeTarget.
  let finalL = clamp01(roundTo(chosen.l, 3))
  const finalAlpha = clamp01(roundTo(chosen.alpha, 2))
  let verified = evalAt(finalL, finalAlpha)
  if (reachedTarget && verified.ratio < normativeTarget) {
    const step = chosenDirection === "darker" ? -0.001 : 0.001
    for (let i = 0; i < 10; i++) {
      finalL = clamp01(roundTo(finalL + step, 3))
      verified = evalAt(finalL, finalAlpha)
      if (verified.ratio >= normativeTarget) break
    }
  }

  const nextValue = formatOklchString(
    finalL,
    verified.c,
    verified.h,
    finalAlpha
  )
  // Re-parse the exact serialized string so `nextRatio` matches what re-evaluation yields.
  const serializedParsed = parseColorCached(nextValue)
  const serializedBg = isCoupledTint
    ? compositeRgb(
        serializedParsed.rgb,
        tintAlpha * serializedParsed.alpha,
        cardRgb!
      )
    : staticBgRgb
  const serializedFg = compositeRgb(
    serializedParsed.rgb,
    serializedParsed.alpha * inputFillMultiplier,
    serializedBg
  )
  const nextRatio = wcagContrastRatio(serializedFg, serializedBg)

  return {
    token: targetToken,
    previousValue: rawFg,
    nextValue,
    previousRatio: initialEval.ratio,
    nextRatio,
    targetRatio: normativeTarget,
    reachedTarget: nextRatio >= normativeTarget,
    polarityInverted,
  }
}

const SPEC_BY_ID: ReadonlyMap<string, ContrastPairSpec> = new Map(
  CONTRAST_PAIR_CATALOG.map((spec) => [spec.id, spec])
)

const SURFACE_FIRST_TOKENS: ReadonlySet<string> = new Set([
  "primary",
  "destructive",
  "ring",
  "sidebar-ring",
  "input",
  "border",
  "sidebar-border",
])

function solveTokenAcrossPairs(
  token: string,
  pairs: readonly ContrastPairSpec[],
  workingStyles: Record<string, string | undefined>,
  options: ContrastAutoFixOptions
): ContrastAutoFixResult | null {
  if (pairs.length === 0) return null
  if (pairs.length === 1) {
    return computeContrastAutoFix(pairs[0]!, workingStyles, options)
  }

  // Compute candidate fix for each failing background, then pick the candidate
  // that maximizes the minimum contrast ratio across every pair in the group.
  const candidates: ContrastAutoFixResult[] = []
  for (const pair of pairs) {
    const fix = computeContrastAutoFix(pair, workingStyles, options)
    if (fix) candidates.push(fix)
  }
  if (candidates.length === 0) return null

  const mode = options.mode ?? "light"
  const contrastLevel = options.contrastLevel ?? "standard"
  const fieldFill = options.fieldFill ?? "outlined"
  const material = options.material ?? "opaque"

  let bestCandidate = candidates[0]!
  let bestMinRatio = -1

  for (const candidate of candidates) {
    const trialStyles = { ...workingStyles, [token]: candidate.nextValue }
    const evaluated = checkThemeContrast(trialStyles, {
      mode,
      contrastLevel,
      fieldFill,
      material,
    })
    let minRatio = Number.POSITIVE_INFINITY
    for (const pair of pairs) {
      const result = evaluated.find((r) => r.id === pair.id)
      if (result) minRatio = Math.min(minRatio, result.ratio)
    }
    if (minRatio > bestMinRatio) {
      bestMinRatio = minRatio
      bestCandidate = candidate
    }
  }

  // If even the best single-pair candidate misses one surface in the group
  // (e.g. a shared fg token against two different surfaces), check extreme
  // gamut-safe endpoints (`L = 0` and `L = 0.96/1.0`) to maximize minimum ratio.
  const targetThreshold = bestCandidate.targetRatio
  if (bestMinRatio < targetThreshold) {
    const parsed = parseColorCached(bestCandidate.previousValue)
    const extremes = [0.05, 0.14, 0.96, 1.0].map((l) => {
      const c = clampOklchToSrgb(l, parsed.oklch.c, parsed.oklch.h)
      return formatOklchString(c.l, c.c, c.h, 1)
    })
    for (const nextValue of extremes) {
      const trialStyles = { ...workingStyles, [token]: nextValue }
      const evaluated = checkThemeContrast(trialStyles, {
        mode,
        contrastLevel,
        fieldFill,
        material,
      })
      let minRatio = Number.POSITIVE_INFINITY
      for (const pair of pairs) {
        const result = evaluated.find((r) => r.id === pair.id)
        if (result) minRatio = Math.min(minRatio, result.ratio)
      }
      if (minRatio > bestMinRatio) {
        bestMinRatio = minRatio
        bestCandidate = {
          ...bestCandidate,
          nextValue,
          nextRatio: minRatio,
          reachedTarget: minRatio >= targetThreshold,
        }
      }
    }
  }

  return bestCandidate
}

/**
 * Compute an atomic multi-surface Fix All patch for all failing `required`
 * pairs (or optionally including `advisory` pairs) in one Color mode. Fixes
 * surface/accent tokens first (`primary`, `destructive`, `ring`, …), then
 * re-evaluates and fixes foreground ink tokens against the updated surfaces so
 * coupled pairs (`primary/bg` + `primary-fg/primary`) converge together cleanly.
 */
export function computeAllContrastFixes(
  results: readonly ContrastResult[],
  styles: Partial<ThemeColorTokens> | Partial<Record<string, string>>,
  options: ContrastAutoFixOptions & { readonly includeAdvisory?: boolean } = {}
): ContrastFixAllResult {
  const includeAdvisory = options.includeAdvisory ?? false
  const workingStyles: Record<string, string | undefined> = { ...styles }
  const modeStyles: Record<string, string> = {}
  const fixes: ContrastAutoFixResult[] = []

  const isTargetFailure = (r: ContrastResult) =>
    !r.unresolved &&
    !r.passes &&
    (r.tier === "required" || (includeAdvisory && r.tier === "advisory"))

  // Phase A: Surface / accent / focus tokens that can act as backgrounds for other pairs.
  const surfaceGroups = new Map<string, ContrastPairSpec[]>()
  for (const r of results) {
    if (!isTargetFailure(r)) continue
    if (!SURFACE_FIRST_TOKENS.has(r.autoFixTarget)) continue
    const spec = SPEC_BY_ID.get(r.id)
    if (!spec) continue
    const list = surfaceGroups.get(r.autoFixTarget) ?? []
    list.push(spec)
    surfaceGroups.set(r.autoFixTarget, list)
  }

  for (const [token, pairs] of surfaceGroups) {
    const allTokenPairs = results
      .filter((r) => r.autoFixTarget === token && r.tier !== "informational")
      .map((r) => SPEC_BY_ID.get(r.id))
      .filter((s): s is ContrastPairSpec => s !== undefined)
    const groupPairs =
      allTokenPairs.length > pairs.length ? allTokenPairs : pairs
    const fix = solveTokenAcrossPairs(token, groupPairs, workingStyles, options)
    if (fix && fix.nextValue !== fix.previousValue) {
      workingStyles[token] = fix.nextValue
      modeStyles[token] = fix.nextValue
      fixes.push(fix)
    }
  }

  // Phase B: Re-evaluate against updated surface tokens, then fix remaining foreground tokens.
  const refreshed =
    fixes.length > 0
      ? checkThemeContrast(workingStyles, {
          mode: options.mode,
          contrastLevel: options.contrastLevel,
          fieldFill: options.fieldFill,
          material: options.material,
        })
      : results

  const fgGroups = new Map<string, ContrastPairSpec[]>()
  for (const r of refreshed) {
    if (!isTargetFailure(r)) continue
    if (SURFACE_FIRST_TOKENS.has(r.autoFixTarget)) continue
    const spec = SPEC_BY_ID.get(r.id)
    if (!spec) continue
    const list = fgGroups.get(r.autoFixTarget) ?? []
    list.push(spec)
    fgGroups.set(r.autoFixTarget, list)
  }

  for (const [token, pairs] of fgGroups) {
    // Include ALL pairs sharing this fg token (even currently passing ones) so
    // adjusting the token for one surface does not regress another surface.
    const allTokenPairs = refreshed
      .filter((r) => r.autoFixTarget === token && r.tier !== "informational")
      .map((r) => SPEC_BY_ID.get(r.id))
      .filter((s): s is ContrastPairSpec => s !== undefined)
    const groupPairs =
      allTokenPairs.length > pairs.length ? allTokenPairs : pairs
    const fix = solveTokenAcrossPairs(token, groupPairs, workingStyles, options)
    if (fix && fix.nextValue !== fix.previousValue) {
      workingStyles[token] = fix.nextValue
      modeStyles[token] = fix.nextValue
      fixes.push(fix)
    }
  }

  return { modeStyles, fixes }
}
