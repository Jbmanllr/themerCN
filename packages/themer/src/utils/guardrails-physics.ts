// Physical-law helpers and Visual Weight Budget (`W`) calculation for Guardrails.
// Pure `utils` layer module (ADR 0003): zero DOM, zero storage, zero `JSON.stringify`.

import * as culori from "culori"
import { VISUAL_WEIGHT_BUDGET, WCAG_CONTRAST } from "../config/constants"
import type {
  ComponentFamilyId,
  ContrastLevel,
  Elevation,
  ModeScopedValue,
  ResolvedSurfacePhysics,
  SrgbTuple,
  ThemeColorTokens,
  ThemeFamilyOverrides,
  ThemeFinishDomain,
  ThemeMode,
  ThemeState,
  VisualWeightBreakdown,
  VisualWeightZone,
} from "../types"
import {
  isYellowInkBand,
  parseColorCached,
  resolveToCompositedSrgb,
  srgbToOklch,
  wcagContrastRatio,
  type ColorParseCache,
} from "./contrast-checker"
import { SIDEBAR_SYNC_MAP, resolveEffectivePhysics } from "./derive-surface"
import { parseLength } from "./length"

const inRgb = culori.inGamut("rgb")

const W_ELEVATION: Readonly<Record<Elevation, number>> = {
  none: 0,
  hairline: 1.0,
  soft: 1.0,
  diffused: 1.5,
  stepped: 1.5,
  hard: 2.0,
}

const DEFAULT_ELEVATION_DEPTH_PX: Readonly<Record<Elevation, number>> = {
  none: 0,
  hairline: 2,
  soft: 1,
  diffused: 8,
  stepped: 3,
  hard: 3,
}

const W_CONTOUR: Readonly<
  Record<ResolvedSurfacePhysics["surfaceContour"], number>
> = {
  flat: 0,
  pillow: 2.0,
}

const W_BEVEL: Readonly<
  Record<ResolvedSurfacePhysics["controlBevel"], number>
> = {
  none: 0,
  subtle: 0.75,
  machined: 1.0,
  press: 1.5,
}

const W_SPECULAR: Readonly<
  Record<ResolvedSurfacePhysics["specularRim"], number>
> = {
  off: 0,
  subtle: 0.5,
  crisp: 1.5,
}

const W_MATERIAL: Readonly<Record<ResolvedSurfacePhysics["material"], number>> =
  {
    opaque: 0,
    frosted: 1.0,
    "liquid-glass": 2.0,
  }

export const PASSIVE_CONTAINER_FAMILIES: readonly ComponentFamilyId[] = [
  "cards",
  "data",
  "feedback",
  "conversation",
  "shell",
]

export const CHROMATIC_DARK_TOKENS = ["primary", "destructive", "ring"] as const

export const YELLOW_INK_PAIRS: readonly (readonly [
  bgKey: string,
  fgKey: string,
])[] = [
  ["primary", "primary-foreground"],
  ["accent", "accent-foreground"],
  ["secondary", "secondary-foreground"],
  ["sidebar-primary", "sidebar-primary-foreground"],
]

const ACTIVE_BEVEL_VALUES: ReadonlySet<string> = new Set([
  "subtle",
  "machined",
  "press",
])

export function displayedModeColors(
  themeState: ThemeState,
  mode: ThemeMode
): ThemeColorTokens {
  const base = themeState.color[mode]
  if (themeState.color.regionPolarity !== "synced-sidebar") return base
  const resolved: ThemeColorTokens = { ...base }
  for (const [sidebarKey, canvasKey] of Object.entries(SIDEBAR_SYNC_MAP) as [
    keyof typeof SIDEBAR_SYNC_MAP,
    (typeof SIDEBAR_SYNC_MAP)[keyof typeof SIDEBAR_SYNC_MAP],
  ][]) {
    resolved[sidebarKey] = base[canvasKey]
  }
  return resolved
}

export function violatesYellowInkRule(
  bgRgb: SrgbTuple,
  fgRgb: SrgbTuple,
  contrastLevel: ContrastLevel
): boolean {
  const bgLch = srgbToOklch(bgRgb)
  if (!isYellowInkBand(bgLch)) return false
  const fgLch = srgbToOklch(fgRgb)
  if (fgLch.l <= 0.25) return false
  const floor =
    contrastLevel === "high"
      ? WCAG_CONTRAST.AAA_NORMAL
      : WCAG_CONTRAST.AA_NORMAL
  return fgLch.l >= 0.45 || wcagContrastRatio(fgRgb, bgRgb) < floor
}

/** Optional local preview context for `evaluateGuardrails` (never cached globally). */
export interface GuardrailsEvaluationOptions {
  /** Local `<Well data-depth="sunken">` preview context when inspecting a sunken cavity. */
  readonly previewDepth?: "sunken"
}

function round2(value: number): number {
  return Number(value.toFixed(2))
}

export function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value
}

export function angularDistanceDeg(a: number, b: number): number {
  return Math.abs(((((a - b + 540) % 360) + 360) % 360) - 180)
}

export function isObliqueLight(angleDeg: number): boolean {
  return angularDistanceDeg(angleDeg, 180) >= 20
}

export function shadowVectorAngleDeg(dx: number, dy: number): number {
  return (180 - (Math.atan2(dx, dy) * 180) / Math.PI + 360) % 360
}

export function resolveLightAngleDeg(
  physics: ResolvedSurfacePhysics,
  finish: ThemeFinishDomain
): number {
  if (finish.lightAngleDeg !== undefined) {
    return ((finish.lightAngleDeg % 360) + 360) % 360
  }
  return physics.lightAngle === "top-left" ? 135 : 180
}

export function resolveModeString(
  raw: ModeScopedValue | undefined,
  mode: ThemeMode
): string | undefined {
  if (raw === undefined) return undefined
  const value = typeof raw === "string" ? raw : raw[mode]
  const trimmed = value?.trim()
  return trimmed ? trimmed : undefined
}

export function cMaxInSrgb(l: number, h: number): number {
  let lo = 0
  let hi = 0.45
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2
    if (inRgb({ mode: "oklch", l, c: mid, h })) lo = mid
    else hi = mid
  }
  return lo
}

function effectiveBorderWidthPx(physics: ResolvedSurfacePhysics): number {
  const px = Math.max(0, parseLength(physics.borderWidth, "px", 0))
  if (px > 0) return px
  return physics.borderStyle === "hairline-ring" ? 0.5 : 0
}

export function hasTranslucentMaterial(
  physics: ResolvedSurfacePhysics,
  finish: ThemeFinishDomain
): boolean {
  return (
    physics.material === "frosted" ||
    physics.material === "liquid-glass" ||
    (finish.glassBlurPx !== undefined && finish.glassBlurPx >= 4)
  )
}

export function isHardElevationActive(
  physics: ResolvedSurfacePhysics,
  finish: ThemeFinishDomain
): boolean {
  if (physics.elevation !== "hard") return false
  const strength = finish.elevationStrengthPct ?? 100
  const depth = finish.elevationDepthPx ?? DEFAULT_ELEVATION_DEPTH_PX.hard
  return strength > 0 && depth > 0
}

function isShadowActive(
  physics: ResolvedSurfacePhysics,
  finish: ThemeFinishDomain
): boolean {
  if (physics.elevation === "none") return false
  const strength = finish.elevationStrengthPct ?? 100
  const depth =
    finish.elevationDepthPx ?? DEFAULT_ELEVATION_DEPTH_PX[physics.elevation]
  return strength > 0 && depth > 0
}

export function isTranslucentColorValue(
  raw: string | undefined,
  cache: ColorParseCache
): boolean {
  if (!raw) return false
  if (/\btransparent\b/i.test(raw)) return true
  const parsed = parseColorCached(raw, cache)
  return parsed.valid && parsed.alpha < 0.98
}

function readUntypedField(
  record: object | undefined,
  key: string
): string | undefined {
  if (!record) return undefined
  const value: unknown = Object.getOwnPropertyDescriptor(record, key)?.value
  return typeof value === "string" ? value : undefined
}

export function hasInsetShadow(raw: string | undefined): boolean {
  return Boolean(raw && /\binset\b/i.test(raw))
}

export function hasSunkenFamilyOverride(
  familyOverrides: ThemeFamilyOverrides,
  mode: ThemeMode
): boolean {
  for (const family of Object.values(familyOverrides)) {
    if (!family) continue
    if (readUntypedField(family, "depth") === "sunken") return true
  }
  const cardShadow = resolveModeString(familyOverrides.cards?.shadow, mode)
  return hasInsetShadow(cardShadow)
}

export function hasSunkenPortalOverride(
  familyOverrides: ThemeFamilyOverrides,
  mode: ThemeMode
): boolean {
  const overlays = familyOverrides.overlays
  if (!overlays) return false
  if (readUntypedField(overlays, "depth") === "sunken") return true
  const shadow = resolveModeString(overlays.shadow, mode)
  return hasInsetShadow(shadow)
}

export function findFalseSignifierFamilies(
  familyOverrides: ThemeFamilyOverrides
): ComponentFamilyId[] {
  const offending: ComponentFamilyId[] = []
  for (const familyId of PASSIVE_CONTAINER_FAMILIES) {
    const family = familyOverrides[familyId]
    if (!family) continue
    const bevel =
      readUntypedField(family, "controlBevel") ??
      readUntypedField(family, "bevel")
    const stateResponse = readUntypedField(family, "stateResponse")
    if (
      (bevel !== undefined && ACTIVE_BEVEL_VALUES.has(bevel)) ||
      stateResponse === "press-depress"
    ) {
      offending.push(familyId)
    }
  }
  return offending
}

export function hasGlassOnGlassOverride(
  physics: ResolvedSurfacePhysics,
  finish: ThemeFinishDomain,
  familyOverrides: ThemeFamilyOverrides,
  mode: ThemeMode,
  cache: ColorParseCache
): boolean {
  if (!hasTranslucentMaterial(physics, finish)) return false
  const cards = familyOverrides.cards
  if (!cards) return false
  const cardMaterial = readUntypedField(cards, "material")
  if (cardMaterial === "frosted" || cardMaterial === "liquid-glass") {
    return true
  }
  const cardBg = resolveModeString(cards.bg, mode)
  return isTranslucentColorValue(cardBg, cache)
}

/**
 * Compute the Visual Weight Budget (`W`, symbol `W` per GLOSSARY.md) across
 * Border, Elevation, Surface Contour, Control Bevel, Specular Rim, and Material.
 */
export function computeVisualWeight(
  themeState: Pick<
    ThemeState,
    "color" | "typography" | "framing" | "finish" | "interaction"
  >
): VisualWeightBreakdown {
  const { color, finish } = themeState
  const physics = resolveEffectivePhysics(themeState)

  // 1. Border (`0.0`–`2.0`)
  const rawBorderWidthPx = Math.max(
    0,
    parseLength(physics.borderWidth, "px", 0)
  )
  let wBorder: number
  if (finish.borderOpacityPct !== undefined) {
    const effWidth = effectiveBorderWidthPx(physics)
    const opacityPct = clamp(finish.borderOpacityPct, 0, 100)
    wBorder =
      effWidth === 0 || opacityPct === 0
        ? 0
        : Math.min(2.0, 0.45 * effWidth + 1.1 * (opacityPct / 100))
  } else if (
    physics.borderStyle === "hairline-ring" &&
    rawBorderWidthPx === 0
  ) {
    wBorder = physics.elevation === "hairline" ? 0.5 : 1.0
  } else if (rawBorderWidthPx === 0) {
    wBorder = 0
  } else if (rawBorderWidthPx >= 2 && color.contrastLevel === "high") {
    wBorder = 2.0
  } else {
    wBorder = 1.0
  }

  // 2. Elevation (`0.0`–`2.2`)
  let wElevation: number
  if (
    finish.elevationStrengthPct !== undefined ||
    finish.elevationDepthPx !== undefined
  ) {
    const strength =
      finish.elevationStrengthPct ?? (physics.elevation === "none" ? 0 : 100)
    const depth =
      finish.elevationDepthPx ?? DEFAULT_ELEVATION_DEPTH_PX[physics.elevation]
    wElevation =
      strength <= 0 || depth <= 0
        ? 0
        : Math.min(2.2, 0.9 * (strength / 100) + 1.1 * (depth / 32))
  } else {
    wElevation = W_ELEVATION[physics.elevation]
  }

  // 3. Surface Contour (`0.0`–`2.0`)
  const wContour =
    finish.contourStrengthPct !== undefined
      ? 2.0 * (clamp(finish.contourStrengthPct, 0, 100) / 100)
      : W_CONTOUR[physics.surfaceContour]

  // 4. Control Bevel (`0.0`–`1.5`)
  const wBevel =
    finish.bevelDepthPct !== undefined
      ? 1.5 * (clamp(finish.bevelDepthPct, 0, 100) / 100)
      : W_BEVEL[physics.controlBevel]

  // 5. Specular Rim (`0.0`–`1.5`)
  const wSpecular =
    finish.specularIntensityPct !== undefined
      ? 1.5 * (clamp(finish.specularIntensityPct, 0, 100) / 100)
      : W_SPECULAR[physics.specularRim]

  // 6. Material (`0.0`–`2.0`)
  const wMaterial =
    finish.glassBlurPx !== undefined
      ? Math.min(2.0, 2.0 * (Math.max(0, finish.glassBlurPx) / 24))
      : W_MATERIAL[physics.material]

  const border = round2(wBorder)
  const elevation = round2(wElevation)
  const contour = round2(wContour)
  const bevel = round2(wBevel)
  const specular = round2(wSpecular)
  const material = round2(wMaterial)
  const total = round2(
    wBorder + wElevation + wContour + wBevel + wSpecular + wMaterial
  )
  const localSunkenTotal = round2(
    total + VISUAL_WEIGHT_BUDGET.SUNKEN_LOCAL_DELTA
  )

  let zone: VisualWeightZone
  if (total > VISUAL_WEIGHT_BUDGET.OVERLOAD_NUDGE) {
    zone = "overload"
  } else if (
    total >= VISUAL_WEIGHT_BUDGET.SWEET_SPOT_MIN &&
    total <= VISUAL_WEIGHT_BUDGET.SWEET_SPOT_MAX
  ) {
    zone = "sweet-spot"
  } else if (total < VISUAL_WEIGHT_BUDGET.MIN_TONAL_ONLY) {
    zone = "under"
  } else {
    zone = "margin"
  }

  return Object.freeze({
    border,
    elevation,
    contour,
    bevel,
    specular,
    material,
    total,
    localSunkenTotal,
    zone,
  })
}

export interface SeparationContext {
  readonly mode: ThemeMode
  readonly contrastLevel: ContrastLevel
  readonly physics: ResolvedSurfacePhysics
  readonly finish: ThemeFinishDomain
  readonly borderRaw: string | undefined
  readonly cache: ColorParseCache
}

export function deltaLMin(
  mode: ThemeMode,
  contrastLevel: ContrastLevel
): number {
  if (contrastLevel === "high") return 0.055
  return mode === "dark" ? 0.04 : 0.035
}

export function isBorderVisible(
  surfaceRgb: SrgbTuple,
  parentRgb: SrgbTuple,
  ctx: SeparationContext
): boolean {
  const effWidth = effectiveBorderWidthPx(ctx.physics)
  const opacityPct = ctx.finish.borderOpacityPct ?? 100
  if (effWidth <= 0 || opacityPct <= 0 || !ctx.borderRaw) return false

  const parsedBorder = parseColorCached(ctx.borderRaw, ctx.cache)
  if (!parsedBorder.valid) return false

  const effAlpha = parsedBorder.alpha * (opacityPct / 100)
  const borderOnS = resolveToCompositedSrgb(
    ctx.borderRaw,
    surfaceRgb,
    ctx.cache
  ).rgb
  const borderOnP = resolveToCompositedSrgb(
    ctx.borderRaw,
    parentRgb,
    ctx.cache
  ).rgb
  const scaledS =
    opacityPct < 100
      ? {
          r: parsedBorder.rgb.r * effAlpha + surfaceRgb.r * (1 - effAlpha),
          g: parsedBorder.rgb.g * effAlpha + surfaceRgb.g * (1 - effAlpha),
          b: parsedBorder.rgb.b * effAlpha + surfaceRgb.b * (1 - effAlpha),
        }
      : borderOnS
  const scaledP =
    opacityPct < 100
      ? {
          r: parsedBorder.rgb.r * effAlpha + parentRgb.r * (1 - effAlpha),
          g: parsedBorder.rgb.g * effAlpha + parentRgb.g * (1 - effAlpha),
          b: parsedBorder.rgb.b * effAlpha + parentRgb.b * (1 - effAlpha),
        }
      : borderOnP

  return (
    Math.max(
      wcagContrastRatio(scaledS, surfaceRgb),
      wcagContrastRatio(scaledP, parentRgb)
    ) >= 1.1
  )
}

export function hasFigureGroundSeparation(
  surfaceRgb: SrgbTuple,
  parentRgb: SrgbTuple,
  ctx: SeparationContext
): boolean {
  const lS = srgbToOklch(surfaceRgb).l
  const lP = srgbToOklch(parentRgb).l
  const dMin = deltaLMin(ctx.mode, ctx.contrastLevel)

  const tonalSep = Math.abs(lS - lP) >= dMin
  if (tonalSep) return true

  const borderVis = isBorderVisible(surfaceRgb, parentRgb, ctx)
  if (borderVis) return true

  const shadowExcludedInDark =
    ctx.mode === "dark" &&
    lP < 0.16 &&
    ctx.physics.darkElevation === "shadow" &&
    ctx.physics.specularRim === "off"
  const shadowVis =
    isShadowActive(ctx.physics, ctx.finish) && !shadowExcludedInDark
  if (shadowVis) return true

  const hasGlass = hasTranslucentMaterial(ctx.physics, ctx.finish)
  const glassRim = hasGlass && (ctx.physics.specularRim !== "off" || borderVis)
  return glassRim
}
