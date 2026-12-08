// OKLCH Layer 2/3 colour transforms and curated Typography Pairings.
//
// Contract:
// - The ONLY Layer 2/3 colour maths module importing `culori`; runs only
//   inside explicit EditorStore actions (never inside `derive-surface.ts`,
//   selectors, or `head-script`).
// - Deterministic from a base checkpoint: returning Neutral Tint, Contrast
//   Level, Accent Chroma, and HSL adjustments to their baseline values returns
//   the exact base `ThemeStyles` reference unchanged.
// - `TYPOGRAPHY_PAIRING_FONTS.geometric` is locked to
//   `Inter / Source Serif 4 / Geist Mono` (Spec #225 / C8).

import * as culori from "culori"
import { defaultHSLAdjustments, defaultLightStyles } from "../config/defaults"
import type {
  AccentChroma,
  ContrastLevel,
  HSLAdjustments,
  NeutralTint,
  ThemeColorKey,
  ThemeMode,
  ThemeModeStyles,
  ThemeStyles,
  TypographyPairing,
} from "../types"
import type { ThemeFontKey } from "../types/theme"
import { adjustThemeStyles, isIdentityHslAdjustment } from "./hsl-adjust"
import { formatCssNumber } from "./length"

const toOklch = culori.converter("oklch")

type ConcreteTypographyPairing = Exclude<TypographyPairing, "custom">

/** Curated 4-slot font stacks for every concrete Layer 2 Typography Pairing. */
export const TYPOGRAPHY_PAIRING_FONTS: Readonly<
  Record<ConcreteTypographyPairing, Readonly<Record<ThemeFontKey, string>>>
> = {
  system: {
    "font-sans": defaultLightStyles["font-sans"],
    "font-heading": defaultLightStyles["font-heading"],
    "font-serif": defaultLightStyles["font-serif"],
    "font-mono": defaultLightStyles["font-mono"],
  },
  geometric: {
    "font-sans": "Inter, ui-sans-serif, system-ui, sans-serif",
    "font-heading": "Inter, ui-sans-serif, system-ui, sans-serif",
    "font-serif": '"Source Serif 4", ui-serif, Georgia, serif',
    "font-mono": '"Geist Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
  },
  editorial: {
    "font-sans": '"Plus Jakarta Sans", ui-sans-serif, system-ui, sans-serif',
    "font-heading": "Newsreader, ui-serif, Georgia, serif",
    "font-serif": "Newsreader, ui-serif, Georgia, serif",
    "font-mono":
      '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
  },
  technical: {
    "font-sans": "Geist, ui-sans-serif, system-ui, sans-serif",
    "font-heading": "Geist, ui-sans-serif, system-ui, sans-serif",
    "font-serif": '"IBM Plex Serif", ui-serif, Georgia, serif',
    "font-mono": '"Geist Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
  },
  rounded: {
    "font-sans": '"Plus Jakarta Sans", ui-sans-serif, system-ui, sans-serif',
    "font-heading": '"Plus Jakarta Sans", ui-sans-serif, system-ui, sans-serif',
    "font-serif": "Lora, ui-serif, Georgia, serif",
    "font-mono": '"Fira Code", ui-monospace, SFMono-Regular, Menlo, monospace',
  },
}

interface OklchTriple {
  l: number
  c: number
  h?: number
  alpha?: number
}

function formatOklchColor(color: OklchTriple): string {
  const l = formatCssNumber(Math.min(1, Math.max(0, color.l)))
  const c = formatCssNumber(Math.max(0, color.c))
  const h = formatCssNumber(color.c === 0 ? 0 : (color.h ?? 0))
  const alpha =
    color.alpha !== undefined && color.alpha < 1
      ? ` / ${formatCssNumber(Math.max(0, color.alpha))}`
      : ""
  return `oklch(${l} ${c} ${h}${alpha})`
}

function parseOklch(value: string | undefined): OklchTriple | null {
  if (!value) return null
  const parsed = culori.parse(value)
  if (!parsed) return null
  const oklch = toOklch(parsed)
  if (!oklch) return null
  return {
    l: oklch.l ?? 0,
    c: oklch.c ?? 0,
    h: oklch.h,
    alpha: oklch.alpha,
  }
}

function clampToSrgbOklch(color: OklchTriple): OklchTriple {
  const clamped = culori.clampChroma(
    { mode: "oklch", l: color.l, c: Math.max(0, color.c), h: color.h },
    "oklch",
    "rgb"
  )
  return {
    l: clamped.l ?? color.l,
    c: Math.max(0, clamped.c ?? 0),
    h: clamped.h ?? color.h,
    alpha: color.alpha,
  }
}

/**
 * Law 4 dark OKLCH chroma clamp: scales light chroma by `0.80` and caps at
 * `92%` of sRGB gamut maximum at `darkL`.
 */
export function deriveDarkChroma(
  lightOklch: { l: number; c: number; h?: number },
  darkL: number
): { mode: "oklch"; l: number; c: number; h?: number } {
  const maxAtDark =
    culori.clampChroma(
      { mode: "oklch", l: darkL, c: 0.4, h: lightOklch.h },
      "oklch",
      "rgb"
    ).c ?? 0
  const cDark = Math.min(0.8 * lightOklch.c, 0.92 * maxAtDark)
  return {
    mode: "oklch",
    l: darkL,
    c: Math.max(0, cDark),
    h: lightOklch.h,
  }
}

/**
 * Law 4 yellow-ink inversion predicate: bright yellow-band accents (`h` in
 * `[65, 125]`, `l >= 0.68`) require dark foreground ink (`L <= 0.18`).
 */
export function shouldInvertPrimaryInk(oklch: {
  l: number
  c?: number
  h?: number
}): boolean {
  return (
    oklch.h !== undefined && oklch.h >= 65 && oklch.h <= 125 && oklch.l >= 0.68
  )
}

const FIXED_TINT_TARGETS: Readonly<
  Record<Exclude<NeutralTint, "auto">, { h: number; c: number }>
> = {
  neutral: { h: 0, c: 0 },
  warm: { h: 78, c: 0.01 },
  cool: { h: 250, c: 0.01 },
  sage: { h: 152, c: 0.009 },
  mauve: { h: 305, c: 0.01 },
}

const ALWAYS_NEUTRAL_KEYS: readonly ThemeColorKey[] = [
  "background",
  "foreground",
  "card",
  "card-foreground",
  "popover",
  "popover-foreground",
  "muted",
  "muted-foreground",
  "border",
  "input",
  "sidebar",
  "sidebar-foreground",
  "sidebar-border",
]

const OPTIONAL_NEUTRAL_KEYS: readonly ThemeColorKey[] = [
  "secondary",
  "secondary-foreground",
  "accent",
  "accent-foreground",
  "sidebar-accent",
  "sidebar-accent-foreground",
]

const ACCENT_CHROMA_KEYS: readonly ThemeColorKey[] = [
  "primary",
  "ring",
  "sidebar-primary",
  "sidebar-ring",
  "chart-1",
  "chart-2",
  "chart-3",
  "chart-4",
  "chart-5",
]

const CHROMA_MULTIPLIER: Readonly<Record<AccentChroma, number>> = {
  monochrome: 0,
  muted: 0.55,
  balanced: 1,
  vivid: 1.35,
}

function resolveTintTarget(
  tint: NeutralTint,
  styles: ThemeModeStyles
): { h: number; c: number } {
  if (tint !== "auto") return FIXED_TINT_TARGETS[tint]
  const primary = parseOklch(styles.primary)
  if (!primary || primary.c < 0.02) return { h: 0, c: 0 }
  return { h: primary.h ?? 0, c: 0.008 }
}

function applyNeutralTintToMode(
  styles: ThemeModeStyles,
  tint: NeutralTint
): ThemeModeStyles {
  const { h, c } = resolveTintTarget(tint, styles)
  const next: ThemeModeStyles = { ...styles }

  const tintKey = (key: ThemeColorKey, onlyIfLowChroma: boolean) => {
    const parsed = parseOklch(next[key])
    if (!parsed) return
    if (onlyIfLowChroma && parsed.c > 0.05) return
    const taper = Math.min(
      1,
      Math.max(0, (1 - parsed.l) / 0.03),
      Math.max(0, parsed.l / 0.1)
    )
    const cEff = c * taper
    const clamped = clampToSrgbOklch({
      l: parsed.l,
      c: cEff,
      h: cEff === 0 ? 0 : h,
      alpha: parsed.alpha,
    })
    next[key] = formatOklchColor(clamped)
  }

  for (const key of ALWAYS_NEUTRAL_KEYS) tintKey(key, false)
  for (const key of OPTIONAL_NEUTRAL_KEYS) tintKey(key, true)
  return next
}

function applyAccentChromaToMode(
  styles: ThemeModeStyles,
  chroma: AccentChroma,
  mode: ThemeMode
): ThemeModeStyles {
  const mult = CHROMA_MULTIPLIER[chroma]
  const next: ThemeModeStyles = { ...styles }

  for (const key of ACCENT_CHROMA_KEYS) {
    const parsed = parseOklch(next[key])
    if (!parsed) continue
    let targetC = parsed.c * mult
    if (mode === "dark" && mult > 1) {
      const darkCap = deriveDarkChroma(
        { l: parsed.l, c: targetC / 0.8, h: parsed.h },
        parsed.l
      )
      targetC = Math.min(targetC, darkCap.c)
    }
    const clamped = clampToSrgbOklch({
      l: parsed.l,
      c: targetC,
      h: targetC === 0 ? 0 : parsed.h,
      alpha: parsed.alpha,
    })
    next[key] = formatOklchColor(clamped)
  }

  const nextPrimary = parseOklch(next.primary)
  if (nextPrimary && shouldInvertPrimaryInk(nextPrimary)) {
    next["primary-foreground"] = formatOklchColor(
      clampToSrgbOklch({ l: 0.16, c: 0.01, h: nextPrimary.h ?? 0 })
    )
  }

  return next
}

const LIGHT_FOREGROUND_KEYS: readonly ThemeColorKey[] = [
  "foreground",
  "card-foreground",
  "popover-foreground",
  "sidebar-foreground",
]

const BORDER_KEYS: readonly ThemeColorKey[] = [
  "border",
  "input",
  "sidebar-border",
]

function adjustLightness(
  value: string | undefined,
  transform: (l: number) => number
): string | undefined {
  const parsed = parseOklch(value)
  if (!parsed) return value
  const clamped = clampToSrgbOklch({
    ...parsed,
    l: Math.min(1, Math.max(0, transform(parsed.l))),
  })
  return formatOklchColor(clamped)
}

function applyContrastLevelToMode(
  styles: ThemeModeStyles,
  level: ContrastLevel,
  mode: ThemeMode
): ThemeModeStyles {
  if (level === "standard") return styles
  const next: ThemeModeStyles = { ...styles }

  if (mode === "light") {
    if (level === "high") {
      for (const key of LIGHT_FOREGROUND_KEYS) {
        next[key] = adjustLightness(next[key], (l) => Math.max(0.08, l - 0.08))!
      }
      next["muted-foreground"] = adjustLightness(
        next["muted-foreground"],
        (l) => Math.max(0.32, l - 0.14)
      )!
      for (const key of BORDER_KEYS) {
        next[key] = adjustLightness(next[key], (l) => Math.max(0.68, l - 0.18))!
      }
    } else {
      for (const key of LIGHT_FOREGROUND_KEYS) {
        next[key] = adjustLightness(next[key], (l) => Math.min(0.26, l + 0.06))!
      }
      next["muted-foreground"] = adjustLightness(
        next["muted-foreground"],
        (l) => Math.min(0.58, l + 0.04)
      )!
    }
  } else {
    // Dark mode with Law 4 anti-halation guard (foreground <= 0.94, bg >= 0.08).
    next.background = adjustLightness(next.background, (l) =>
      Math.max(0.08, l)
    )!
    if (level === "high") {
      for (const key of LIGHT_FOREGROUND_KEYS) {
        next[key] = adjustLightness(next[key], (l) => Math.min(0.94, l + 0.04))!
      }
      next["muted-foreground"] = adjustLightness(
        next["muted-foreground"],
        (l) => Math.min(0.84, l + 0.1)
      )!
      for (const key of BORDER_KEYS) {
        next[key] = adjustLightness(next[key], (l) => Math.min(0.55, l + 0.16))!
      }
    } else {
      for (const key of LIGHT_FOREGROUND_KEYS) {
        next[key] = adjustLightness(next[key], (l) =>
          Math.min(0.9, Math.max(0.76, l - 0.04))
        )!
      }
    }
  }

  return next
}

/** Input options for `applyColorTransforms`. */
export interface ColorTransformContext {
  /** Target Neutral Tint axis. */
  neutralTint: NeutralTint
  /** Checkpoint's baseline Neutral Tint axis. */
  baseNeutralTint: NeutralTint
  /** Target Contrast Level axis. */
  contrastLevel: ContrastLevel
  /** Checkpoint's baseline Contrast Level axis. */
  baseContrastLevel: ContrastLevel
  /** Target Accent Chroma override. */
  accentChroma: AccentChroma
  /** Checkpoint's baseline Accent Chroma override. */
  baseAccentChroma: AccentChroma
  /** Optional HSL adjustments to compose after OKLCH transforms. */
  hslAdjustments?: HSLAdjustments
  /** Registered Host extra colour keys (for HSL adjustments). */
  extraColorKeys?: readonly string[]
}

/**
 * Recompute `ThemeStyles` deterministically from a base checkpoint for
 * `neutralTint`, `accentChroma`, `contrastLevel`, and `hslAdjustments`.
 * Returns `base` verbatim when every transform matches the checkpoint baseline.
 */
export function applyColorTransforms(
  base: ThemeStyles,
  ctx: ColorTransformContext
): ThemeStyles {
  const hsl = ctx.hslAdjustments ?? defaultHSLAdjustments
  const tintChanged = ctx.neutralTint !== ctx.baseNeutralTint
  const chromaChanged = ctx.accentChroma !== ctx.baseAccentChroma
  const contrastChanged = ctx.contrastLevel !== ctx.baseContrastLevel
  const hslChanged = !isIdentityHslAdjustment(hsl)

  if (!tintChanged && !chromaChanged && !contrastChanged && !hslChanged) {
    return base
  }

  let light = base.light
  let dark = base.dark

  if (tintChanged) {
    light = applyNeutralTintToMode(light, ctx.neutralTint)
    dark = applyNeutralTintToMode(dark, ctx.neutralTint)
  }
  if (chromaChanged) {
    light = applyAccentChromaToMode(light, ctx.accentChroma, "light")
    dark = applyAccentChromaToMode(dark, ctx.accentChroma, "dark")
  }
  if (contrastChanged) {
    light = applyContrastLevelToMode(light, ctx.contrastLevel, "light")
    dark = applyContrastLevelToMode(dark, ctx.contrastLevel, "dark")
  }

  const transformed: ThemeStyles = { light, dark }
  return hslChanged
    ? adjustThemeStyles(transformed, hsl, ctx.extraColorKeys ?? [])
    : transformed
}
