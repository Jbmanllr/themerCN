// OKLCH colour transforms, checkpoint role-impact checks, and 1-click Brand
// Accent derivation.
//
// Contract:
// - The ONLY colour-transform maths module importing `culori`; runs strictly
//   inside explicit EditorStore actions (never inside `derive-surface.ts`,
//   selectors, or `head-script`).
// - Deterministic from a base checkpoint: returning Neutral Tint, Contrast
//   Level, Accent Chroma, and HSL adjustments to their baseline values returns
//   the exact base `ColorTokenPair` reference unchanged.
// - `deriveBrandAccent` guarantees WCAG AA (>= 4.5:1) primary-foreground
//   contrast in both light and dark modes for every valid CSS colour seed
//   without mutating `destructive`, charts, or unrelated neutrals.

import * as culori from "culori"
import { defaultHSLAdjustments } from "../config/defaults"
import { TYPOGRAPHY_PAIRING_FONTS } from "../config/typography-pairings"
import type {
  AccentChroma,
  ColorTransformCheckpoint,
  ContrastLevel,
  HSLAdjustments,
  NeutralTint,
  ThemeColorDomain,
  ThemeColorKey,
  ThemeColorTokens,
  ThemeMode,
} from "../types"
import { isYellowInkOklch } from "./derive-surface"
import {
  adjustThemeColors,
  isIdentityHslAdjustment,
  type ColorTokenPair,
} from "./hsl-adjust"
import { formatCssNumber } from "./length"

export { TYPOGRAPHY_PAIRING_FONTS }

const toOklch = culori.converter("oklch")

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
 * Law 4 yellow-ink inversion predicate: bright chromatic yellow-band accents
 * (`h` in `[65, 125]`, `l >= 0.68`, `c >= 0.06`) require dark foreground ink
 * (`L <= 0.18`). Near-achromatic warm whites/grays (`c < 0.06`) are excluded.
 */
export function shouldInvertPrimaryInk(oklch: {
  readonly l: number
  readonly c?: number
  readonly h?: number
}): boolean {
  return (
    oklch.h !== undefined &&
    oklch.c !== undefined &&
    isYellowInkOklch(oklch.l, oklch.c, oklch.h)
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

const NEUTRAL_TINT_AFFECTED_SET: ReadonlySet<string> = new Set([
  ...ALWAYS_NEUTRAL_KEYS,
  ...OPTIONAL_NEUTRAL_KEYS,
])

const ACCENT_CHROMA_AFFECTED_SET: ReadonlySet<string> = new Set([
  ...ACCENT_CHROMA_KEYS,
  "primary-foreground",
])

const CONTRAST_AFFECTED_SET: ReadonlySet<string> = new Set([
  "background",
  ...LIGHT_FOREGROUND_KEYS,
  "muted-foreground",
  ...BORDER_KEYS,
])

const CHROMA_MULTIPLIER: Readonly<Record<AccentChroma, number>> = {
  monochrome: 0,
  muted: 0.55,
  balanced: 1,
  vivid: 1.35,
}

function resolveTintTarget(
  tint: NeutralTint,
  tokens: ThemeColorTokens
): { h: number; c: number } {
  if (tint !== "auto") return FIXED_TINT_TARGETS[tint]
  const primary = parseOklch(tokens.primary)
  if (!primary || primary.c < 0.02) return { h: 0, c: 0 }
  return { h: primary.h ?? 0, c: 0.008 }
}

/** Apply Neutral Tint to a single mode's colour tokens (exported for `auto` re-tinting). */
export function applyNeutralTintToMode(
  tokens: ThemeColorTokens,
  tint: NeutralTint
): ThemeColorTokens {
  const { h, c } = resolveTintTarget(tint, tokens)
  const next: ThemeColorTokens = { ...tokens }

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
  tokens: ThemeColorTokens,
  chroma: AccentChroma,
  baseChroma: AccentChroma,
  mode: ThemeMode
): ThemeColorTokens {
  const baseMult = CHROMA_MULTIPLIER[baseChroma] || 1
  const mult =
    chroma === "monochrome" ? 0 : CHROMA_MULTIPLIER[chroma] / baseMult
  if (mult === 1) return tokens
  const next: ThemeColorTokens = { ...tokens }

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

function adjustLightness(
  value: string,
  transform: (l: number) => number
): string {
  const parsed = parseOklch(value)
  if (!parsed) return value
  const clamped = clampToSrgbOklch({
    ...parsed,
    l: Math.min(1, Math.max(0, transform(parsed.l))),
  })
  return formatOklchColor(clamped)
}

const CONTRAST_RANK: Readonly<Record<ContrastLevel, number>> = {
  soft: -1,
  standard: 0,
  high: 1,
}

function applyContrastLevelToMode(
  tokens: ThemeColorTokens,
  level: ContrastLevel,
  baseLevel: ContrastLevel,
  mode: ThemeMode
): ThemeColorTokens {
  const delta = CONTRAST_RANK[level] - CONTRAST_RANK[baseLevel]
  if (delta === 0) return tokens
  const steps = Math.abs(delta)
  const next: ThemeColorTokens = { ...tokens }

  if (mode === "light") {
    if (delta > 0) {
      for (const key of LIGHT_FOREGROUND_KEYS) {
        next[key] = adjustLightness(next[key], (l) =>
          Math.max(0.08, l - 0.08 * steps)
        )
      }
      next["muted-foreground"] = adjustLightness(
        next["muted-foreground"],
        (l) => Math.max(0.32, l - 0.14 * steps)
      )
      for (const key of BORDER_KEYS) {
        next[key] = adjustLightness(next[key], (l) =>
          Math.max(0.68, l - 0.18 * steps)
        )
      }
    } else {
      for (const key of LIGHT_FOREGROUND_KEYS) {
        next[key] = adjustLightness(next[key], (l) =>
          Math.min(0.28, l + 0.06 * steps)
        )
      }
      const mutedStep = baseLevel === "high" ? 0.08 : 0.04
      next["muted-foreground"] = adjustLightness(
        next["muted-foreground"],
        (l) => Math.min(0.58, l + mutedStep * steps)
      )
      if (baseLevel === "high") {
        for (const key of BORDER_KEYS) {
          next[key] = adjustLightness(next[key], (l) =>
            Math.min(0.88, l + 0.18 * steps)
          )
        }
      }
    }
  } else {
    // Dark mode with Law 4 anti-halation guard (foreground <= 0.94, bg >= 0.08).
    next.background = adjustLightness(next.background, (l) => Math.max(0.08, l))
    if (delta > 0) {
      for (const key of LIGHT_FOREGROUND_KEYS) {
        next[key] = adjustLightness(next[key], (l) =>
          Math.min(0.94, l + 0.04 * steps)
        )
      }
      next["muted-foreground"] = adjustLightness(
        next["muted-foreground"],
        (l) => Math.min(0.84, l + 0.1 * steps)
      )
      for (const key of BORDER_KEYS) {
        next[key] = adjustLightness(next[key], (l) =>
          Math.min(0.55, l + 0.16 * steps)
        )
      }
    } else {
      for (const key of LIGHT_FOREGROUND_KEYS) {
        next[key] = adjustLightness(next[key], (l) =>
          Math.min(0.9, Math.max(0.76, l - 0.04 * steps))
        )
      }
      if (baseLevel === "high") {
        next["muted-foreground"] = adjustLightness(
          next["muted-foreground"],
          (l) => Math.max(0.6, l - 0.06 * steps)
        )
        for (const key of BORDER_KEYS) {
          next[key] = adjustLightness(next[key], (l) =>
            Math.max(0.28, l - 0.14 * steps)
          )
        }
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
  /** Target Accent Chroma axis. */
  accentChroma: AccentChroma
  /** Checkpoint's baseline Accent Chroma axis. */
  baseAccentChroma: AccentChroma
  /** Optional HSL adjustments to compose after OKLCH transforms. */
  hslAdjustments?: HSLAdjustments
  /** Registered Host extra colour keys (for HSL adjustments). */
  extraColorKeys?: readonly string[]
}

/**
 * Recompute light and dark `ThemeColorTokens` deterministically from a base
 * checkpoint for `neutralTint`, `accentChroma`, `contrastLevel`, and
 * `hslAdjustments`. Returns `base` verbatim when every transform matches the
 * checkpoint baseline.
 */
export function applyColorTransforms(
  base: ColorTokenPair,
  ctx: ColorTransformContext
): ColorTokenPair {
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
    light = applyAccentChromaToMode(
      light,
      ctx.accentChroma,
      ctx.baseAccentChroma,
      "light"
    )
    dark = applyAccentChromaToMode(
      dark,
      ctx.accentChroma,
      ctx.baseAccentChroma,
      "dark"
    )
  }
  if (contrastChanged) {
    light = applyContrastLevelToMode(
      light,
      ctx.contrastLevel,
      ctx.baseContrastLevel,
      "light"
    )
    dark = applyContrastLevelToMode(
      dark,
      ctx.contrastLevel,
      ctx.baseContrastLevel,
      "dark"
    )
  }

  const transformed: ColorTokenPair = { light, dark }
  return hslChanged
    ? adjustThemeColors(transformed, hsl, ctx.extraColorKeys ?? [])
    : transformed
}

/**
 * Whether a colour role is actively mutated by any transform currently
 * diverging from `colorDomain.checkpoint`. Used by manual swatch edits and
 * `applyBrandAccent` to decide between updating the checkpoint in lockstep vs
 * baking displayed colours into a new baseline.
 */
export function isColorRoleAffectedByActiveTransforms(
  key: string,
  colorDomain: ThemeColorDomain
): boolean {
  const cp = colorDomain.checkpoint
  if (!cp) return false
  if (!isIdentityHslAdjustment(colorDomain.hslAdjustments)) return true
  if (
    colorDomain.neutralTint !== cp.baseNeutralTint &&
    NEUTRAL_TINT_AFFECTED_SET.has(key)
  ) {
    return true
  }
  if (
    colorDomain.accentChroma !== cp.baseAccentChroma &&
    ACCENT_CHROMA_AFFECTED_SET.has(key)
  ) {
    return true
  }
  if (
    colorDomain.contrastLevel !== cp.baseContrastLevel &&
    CONTRAST_AFFECTED_SET.has(key)
  ) {
    return true
  }
  return false
}

const WCAG_AA_TARGET = 4.5

function pickWcagAaForeground(bgOklch: OklchTriple): string {
  const bgColor = {
    mode: "oklch" as const,
    l: bgOklch.l,
    c: bgOklch.c,
    h: bgOklch.h,
  }
  const nearWhite = clampToSrgbOklch({
    l: 0.985,
    c: Math.min(0.006, bgOklch.c * 0.05),
    h: bgOklch.h,
  })
  const nearDark = clampToSrgbOklch({
    l: 0.16,
    c: Math.min(0.015, bgOklch.c * 0.12),
    h: bgOklch.h,
  })

  const whiteRatio = culori.wcagContrast(bgColor, {
    mode: "oklch",
    l: nearWhite.l,
    c: nearWhite.c,
    h: nearWhite.h,
  })
  const darkRatio = culori.wcagContrast(bgColor, {
    mode: "oklch",
    l: nearDark.l,
    c: nearDark.c,
    h: nearDark.h,
  })

  const preferDark = shouldInvertPrimaryInk(bgOklch) || darkRatio > whiteRatio
  if (!preferDark && whiteRatio >= WCAG_AA_TARGET) {
    return formatOklchColor(nearWhite)
  }
  if (preferDark && darkRatio >= WCAG_AA_TARGET) {
    return formatOklchColor(nearDark)
  }

  // Fallback to pure white vs pure black — CR(white, c) * CR(c, black) = 21,
  // so max >= sqrt(21) ≈ 4.5826 > 4.5 is mathematically guaranteed.
  const pureWhite = { mode: "oklch" as const, l: 1, c: 0, h: 0 }
  const pureBlack = { mode: "oklch" as const, l: 0, c: 0, h: 0 }
  const pureWhiteRatio = culori.wcagContrast(bgColor, pureWhite)
  const pureBlackRatio = culori.wcagContrast(bgColor, pureBlack)
  if (shouldInvertPrimaryInk(bgOklch) && pureBlackRatio >= WCAG_AA_TARGET) {
    return formatOklchColor(pureBlack)
  }
  return pureWhiteRatio >= pureBlackRatio
    ? formatOklchColor(pureWhite)
    : formatOklchColor(pureBlack)
}

interface ModeBrandTokens {
  readonly primary: string
  readonly primaryForeground: string
  readonly ring: string
}

function deriveModeBrandTokens(
  seedOklch: OklchTriple,
  mode: ThemeMode
): ModeBrandTokens {
  let primaryOklch: OklchTriple
  if (mode === "light") {
    primaryOklch = clampToSrgbOklch({
      l: seedOklch.l,
      c: seedOklch.c,
      h: seedOklch.h,
    })
  } else {
    const darkL =
      seedOklch.l < 0.52
        ? Math.min(0.76, Math.max(0.62, 1.05 - seedOklch.l))
        : seedOklch.l > 0.88
          ? Math.min(0.92, seedOklch.l)
          : Math.min(0.82, Math.max(0.64, seedOklch.l + 0.1))
    const darkDerived = deriveDarkChroma(seedOklch, darkL)
    primaryOklch = clampToSrgbOklch({
      l: darkDerived.l,
      c: darkDerived.c,
      h: darkDerived.h,
    })
  }

  const primary = formatOklchColor(primaryOklch)
  const primaryForeground = pickWcagAaForeground(primaryOklch)
  const ringOklch = clampToSrgbOklch({
    l:
      mode === "light"
        ? Math.min(0.74, Math.max(0.45, primaryOklch.l))
        : Math.min(0.78, Math.max(0.5, primaryOklch.l * 0.94)),
    c: primaryOklch.c * 0.88,
    h: primaryOklch.h,
  })
  return {
    primary,
    primaryForeground,
    ring: formatOklchColor(ringOklch),
  }
}

function applyBrandPatchToTokens(
  tokens: ThemeColorTokens,
  brand: ModeBrandTokens,
  includeSidebar: boolean
): ThemeColorTokens {
  const next: ThemeColorTokens = {
    ...tokens,
    primary: brand.primary,
    "primary-foreground": brand.primaryForeground,
    ring: brand.ring,
  }
  if (includeSidebar) {
    next["sidebar-primary"] = brand.primary
    next["sidebar-primary-foreground"] = brand.primaryForeground
    next["sidebar-ring"] = brand.ring
  }
  return next
}

/**
 * Derive and apply a 1-click OKLCH Brand Accent from `seedColor` onto
 * `colorDomain`:
 * - Updates `primary`, WCAG AA (`>= 4.5:1`) `primary-foreground`, `ring`, and
 *   (whenever `regionPolarity !== "synced-sidebar"`) `sidebar-primary`,
 *   `sidebar-primary-foreground`, `sidebar-ring` across light and dark modes.
 * - Never alters `destructive`, `destructive-foreground`, charts, or unrelated
 *   neutrals (except re-tinting neutrals when `neutralTint === "auto"`).
 * - Honors the conditional `color.checkpoint` contract: updates checkpoint
 *   roles in lockstep when untouched by active transforms, or bakes displayed
 *   colours as the new baseline when affected.
 *
 * Returns `null` if `seedColor` cannot be parsed as a valid CSS colour.
 */
export function deriveBrandAccent(
  colorDomain: ThemeColorDomain,
  seedColor: string,
  extraColorKeys: readonly string[] = []
): ThemeColorDomain | null {
  const seed = parseOklch(seedColor)
  if (!seed) return null

  const lightBrand = deriveModeBrandTokens(seed, "light")
  const darkBrand = deriveModeBrandTokens(seed, "dark")
  const includeSidebar = colorDomain.regionPolarity !== "synced-sidebar"
  const touchedKeys = includeSidebar
    ? [
        "primary",
        "primary-foreground",
        "ring",
        "sidebar-primary",
        "sidebar-primary-foreground",
        "sidebar-ring",
      ]
    : ["primary", "primary-foreground", "ring"]

  const cp = colorDomain.checkpoint
  const affected = touchedKeys.some((key) =>
    isColorRoleAffectedByActiveTransforms(key, colorDomain)
  )

  if (cp && !affected) {
    let nextCpLight = applyBrandPatchToTokens(
      cp.light,
      lightBrand,
      includeSidebar
    )
    let nextCpDark = applyBrandPatchToTokens(cp.dark, darkBrand, includeSidebar)
    if (colorDomain.neutralTint === "auto" && cp.baseNeutralTint === "auto") {
      nextCpLight = applyNeutralTintToMode(nextCpLight, "auto")
      nextCpDark = applyNeutralTintToMode(nextCpDark, "auto")
    }
    const nextCheckpoint: ColorTransformCheckpoint = {
      ...cp,
      light: nextCpLight,
      dark: nextCpDark,
    }
    const recomputed = applyColorTransforms(
      { light: nextCheckpoint.light, dark: nextCheckpoint.dark },
      {
        neutralTint: colorDomain.neutralTint,
        baseNeutralTint: nextCheckpoint.baseNeutralTint,
        contrastLevel: colorDomain.contrastLevel,
        baseContrastLevel: nextCheckpoint.baseContrastLevel,
        accentChroma: colorDomain.accentChroma,
        baseAccentChroma: nextCheckpoint.baseAccentChroma,
        hslAdjustments: colorDomain.hslAdjustments,
        extraColorKeys,
      }
    )
    return {
      ...colorDomain,
      light: recomputed.light,
      dark: recomputed.dark,
      checkpoint: nextCheckpoint,
    }
  }

  // No active checkpoint, or active transforms affect the brand roles -> bake
  // current displayed colours cleanly (checkpoint omitted, neutral HSL).
  let nextLight = applyBrandPatchToTokens(
    colorDomain.light,
    lightBrand,
    includeSidebar
  )
  let nextDark = applyBrandPatchToTokens(
    colorDomain.dark,
    darkBrand,
    includeSidebar
  )
  if (colorDomain.neutralTint === "auto") {
    nextLight = applyNeutralTintToMode(nextLight, "auto")
    nextDark = applyNeutralTintToMode(nextDark, "auto")
  }
  const withoutCheckpoint = { ...colorDomain }
  delete withoutCheckpoint.checkpoint
  return {
    ...withoutCheckpoint,
    light: nextLight,
    dark: nextDark,
    hslAdjustments: defaultHSLAdjustments,
  }
}
