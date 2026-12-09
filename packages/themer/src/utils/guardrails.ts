// Live Guardrails engine: WeakMap-memoized evaluation combining the 29-pair
// WCAG 2.2 + SC 1.4.11 + advisory beta APCA contrast audit, all 4 Physical
// Laws + Norman Anti-False-Signifier rule, Visual Weight Budget (`W`), and
// deterministic 2-phase idempotent 1-click Harmonize over v2 5-domain ThemeState.

import * as culori from "culori"
import { VISUAL_WEIGHT_BUDGET, WCAG_CONTRAST } from "../config/constants"
import {
  pruneFamilyOverrides,
  pruneFinishDomain,
  pruneFramingDomain,
} from "../config/theme-normalization"
import type {
  ComponentFamilyId,
  ContrastLevel,
  ContrastPairSpec,
  ContrastResult,
  CustomShadowScale,
  Elevation,
  GuardrailsHarmonizePreview,
  GuardrailsReport,
  GuardrailsStatus,
  HarmonizeDiffItem,
  HarmonizePatch,
  ModeScopedValue,
  PhysicsFinding,
  ResolvedSurfacePhysics,
  SrgbTuple,
  ThemeColorTokens,
  ThemeFamilyOverrides,
  ThemeFinishDomain,
  ThemeFramingDomain,
  ThemeMode,
  ThemeState,
  VisualWeightBreakdown,
  VisualWeightZone,
} from "../types"
import {
  CONTRAST_PAIR_CATALOG,
  checkThemeContrast,
  computeAllContrastFixes,
  computeContrastAutoFix,
  createColorParseCache,
  isYellowInkBand,
  parseColorCached,
  resolveDerivedSurfaces,
  resolveToCompositedSrgb,
  srgbToOklch,
  wcagContrastRatio,
  type ColorParseCache,
} from "./contrast-checker"
import {
  SIDEBAR_SYNC_MAP,
  computeInnerRadiusPx,
  computeOuterRadiusPx,
  deriveSurfaceProperties,
  resolveEffectivePhysics,
  resolveFinishDefaults,
} from "./derive-surface"
import { formatCssNumber, parseLength } from "./length"
import { resolveModeShadowInputs } from "./shadows"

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

const PASSIVE_CONTAINER_FAMILIES: readonly ComponentFamilyId[] = [
  "cards",
  "data",
  "feedback",
  "conversation",
  "shell",
]

const CHROMATIC_DARK_TOKENS = ["primary", "destructive", "ring"] as const

const YELLOW_INK_PAIRS: readonly (readonly [bgKey: string, fgKey: string])[] = [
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

function displayedModeColors(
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

function violatesYellowInkRule(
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

function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value
}

function angularDistanceDeg(a: number, b: number): number {
  return Math.abs(((((a - b + 540) % 360) + 360) % 360) - 180)
}

function isObliqueLight(angleDeg: number): boolean {
  return angularDistanceDeg(angleDeg, 180) >= 20
}

function shadowVectorAngleDeg(dx: number, dy: number): number {
  return (180 - (Math.atan2(dx, dy) * 180) / Math.PI + 360) % 360
}

function resolveLightAngleDeg(
  physics: ResolvedSurfacePhysics,
  finish: ThemeFinishDomain
): number {
  if (finish.lightAngleDeg !== undefined) {
    return ((finish.lightAngleDeg % 360) + 360) % 360
  }
  return physics.lightAngle === "top-left" ? 135 : 180
}

function resolveModeString(
  raw: ModeScopedValue | undefined,
  mode: ThemeMode
): string | undefined {
  if (raw === undefined) return undefined
  const value = typeof raw === "string" ? raw : raw[mode]
  const trimmed = value?.trim()
  return trimmed ? trimmed : undefined
}

function cMaxInSrgb(l: number, h: number): number {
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

function hasTranslucentMaterial(
  physics: ResolvedSurfacePhysics,
  finish: ThemeFinishDomain
): boolean {
  return (
    physics.material === "frosted" ||
    physics.material === "liquid-glass" ||
    (finish.glassBlurPx !== undefined && finish.glassBlurPx >= 4)
  )
}

function isHardElevationActive(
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

function isTranslucentColorValue(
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
  if (!record || !(key in record)) return undefined
  const value = (record as Record<string, unknown>)[key]
  return typeof value === "string" ? value : undefined
}

function hasInsetShadow(raw: string | undefined): boolean {
  return Boolean(raw && /\binset\b/i.test(raw))
}

function hasSunkenFamilyOverride(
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

function hasSunkenPortalOverride(
  familyOverrides: ThemeFamilyOverrides,
  mode: ThemeMode
): boolean {
  const overlays = familyOverrides.overlays
  if (!overlays) return false
  if (readUntypedField(overlays, "depth") === "sunken") return true
  const shadow = resolveModeString(overlays.shadow, mode)
  return hasInsetShadow(shadow)
}

function findFalseSignifierFamilies(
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

function hasGlassOnGlassOverride(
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

interface SeparationContext {
  readonly mode: ThemeMode
  readonly contrastLevel: ContrastLevel
  readonly physics: ResolvedSurfacePhysics
  readonly finish: ThemeFinishDomain
  readonly borderRaw: string | undefined
  readonly cache: ColorParseCache
}

function deltaLMin(mode: ThemeMode, contrastLevel: ContrastLevel): number {
  if (contrastLevel === "high") return 0.055
  return mode === "dark" ? 0.04 : 0.035
}

function isBorderVisible(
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

function hasFigureGroundSeparation(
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

function evaluatePhysicsLaws(
  themeState: ThemeState,
  mode: ThemeMode,
  visualWeight: VisualWeightBreakdown,
  cache: ColorParseCache,
  options?: GuardrailsEvaluationOptions
): PhysicsFinding[] {
  const findings: PhysicsFinding[] = []
  const { color, framing, finish, familyOverrides } = themeState
  const modeColors = displayedModeColors(themeState, mode)
  const derived = deriveSurfaceProperties(themeState, mode)
  const physics = derived.physics
  const { canvasRgb, cardRgb, trayRgb, wellRgb } = resolveDerivedSurfaces(
    modeColors,
    mode,
    physics.material,
    cache
  )

  const sepCtx: SeparationContext = {
    mode,
    contrastLevel: color.contrastLevel,
    physics,
    finish,
    borderRaw: modeColors.border,
    cache,
  }

  const lBg = srgbToOklch(canvasRgb).l
  const lCard = cardRgb ? srgbToOklch(cardRgb).l : lBg
  const dMin = deltaLMin(mode, color.contrastLevel)
  const borderVisCardBg = cardRgb
    ? isBorderVisible(cardRgb, canvasRgb, sepCtx)
    : false

  // --- Law 1: Figure-Ground Separation ---
  if (framing.envelope !== "open" && cardRgb) {
    const law1Failed =
      framing.envelope === "nested" && trayRgb
        ? !hasFigureGroundSeparation(trayRgb, canvasRgb, sepCtx) ||
          !hasFigureGroundSeparation(cardRgb, trayRgb, sepCtx)
        : !hasFigureGroundSeparation(cardRgb, canvasRgb, sepCtx)

    if (law1Failed) {
      findings.push({
        id: "law-1-separation",
        law: 1,
        severity: "error",
        title: "Card merges into parent surface",
        message:
          "Raise tonal step, enable a visible border, or add valid elevation so cards separate from their parent plane.",
        autoFixable: true,
        targetToken: "border",
      })
    }
  }

  if (wellRgb && modeColors.muted) {
    const mutedRgb = resolveToCompositedSrgb(
      modeColors.muted,
      wellRgb,
      cache
    ).rgb
    const lMuted = srgbToOklch(mutedRgb).l
    const lWell = srgbToOklch(wellRgb).l
    if (
      Math.abs(lMuted - lWell) < dMin &&
      !isBorderVisible(mutedRgb, wellRgb, sepCtx)
    ) {
      findings.push({
        id: "law-1-well-separation",
        law: 1,
        severity: "warn",
        title: "Muted tracks blend inside sunken wells",
        message:
          "Progress and Skeleton muted fills sit close to --surface-well; add contrast or a subtle border.",
        autoFixable: false,
        targetToken: "muted",
      })
    }
  }

  // --- Law 2: Lighting Unity, 6 Hard Contradictions & Norman Anti-False-Signifier ---
  const hasGlass = hasTranslucentMaterial(physics, finish)
  const hardElev = isHardElevationActive(physics, finish)
  const lightAngleDeg = resolveLightAngleDeg(physics, finish)

  if (hasGlass && (hardElev || isObliqueLight(lightAngleDeg))) {
    findings.push({
      id: "law-2-hard-glass",
      law: 2,
      severity: "error",
      title: "Hard shadow or oblique light on glass",
      message:
        "Translucent materials refract diffused overhead light; replace hard shadows with diffused elevation and align light overhead.",
      autoFixable: true,
    })
  }

  if (hasSunkenPortalOverride(familyOverrides, mode)) {
    findings.push({
      id: "law-2-sunken-portal",
      law: 2,
      severity: "error",
      title: "Floating overlays cannot be sunken",
      message:
        "Dialogs, popovers, and menus float above the page; remove sunken depth or inset well shadows from the overlays family.",
      autoFixable: true,
    })
  }

  const pillowActive =
    physics.surfaceContour === "pillow" ||
    (finish.contourStrengthPct !== undefined && finish.contourStrengthPct >= 25)
  const sunkenActive =
    options?.previewDepth === "sunken" ||
    hasSunkenFamilyOverride(familyOverrides, mode)

  if (pillowActive && (finish.profile === "flat" || sunkenActive)) {
    findings.push({
      id: "law-2-pillow-conflict",
      law: 2,
      severity: "error",
      title: "Pillow contour conflicts with flat or sunken surface",
      message:
        "Convex pillow curvature contradicts flat Finish or sunken depth; reset Surface Contour to flat.",
      autoFixable: true,
    })
  }

  if (finish.shadows) {
    const shadowInputs = resolveModeShadowInputs(finish.shadows, mode)
    const dx = parseLength(shadowInputs.offsetX, "px", 0)
    const dy = parseLength(shadowInputs.offsetY, "px", 0)
    if (Math.hypot(dx, dy) >= 1) {
      const bottomLit = dy < -0.5
      const angleMismatch =
        (physics.controlBevel !== "none" || physics.specularRim !== "off") &&
        angularDistanceDeg(shadowVectorAngleDeg(dx, dy), lightAngleDeg) > 25
      if (bottomLit || angleMismatch) {
        findings.push({
          id: "law-2-angle-desync",
          law: 2,
          severity: "error",
          title: "Shadow vector disagrees with light angle",
          message: bottomLit
            ? "Shadows must cast downward from an overhead or top-left light source, never upward."
            : "Align shadow offsets with the active Light Angle so bevels, specular rims, and drop shadows share one light source.",
          autoFixable: true,
        })
      }
    }
  }

  if (hasGlassOnGlassOverride(physics, finish, familyOverrides, mode, cache)) {
    findings.push({
      id: "law-2-glass-on-glass",
      law: 2,
      severity: "error",
      title: "Translucent glass stacked on glass",
      message:
        "Keep inner cards opaque over translucent trays to preserve legibility and avoid compounding blur.",
      autoFixable: true,
    })
  }

  if (sunkenActive && (finish.profile === "graphic" || hardElev)) {
    findings.push({
      id: "law-2-sunken-graphic",
      law: 2,
      severity: "error",
      title: "Sunken cavity conflicts with graphic hard shadow",
      message:
        "Hard offset print shadows cannot coexist with sunken inset cavities; remove sunken cavity overrides.",
      autoFixable: true,
    })
  }

  const falseSignifiers = findFalseSignifierFamilies(familyOverrides)
  if (falseSignifiers.length > 0) {
    findings.push({
      id: "law-2-false-signifier",
      law: 2,
      severity: "error",
      title: "Tactile press signifier on passive container",
      message: `Passive container families (${falseSignifiers.join(", ")}) must not carry Control Bevel or press-depress responses.`,
      autoFixable: true,
    })
  }

  // --- Law 3: Concentric Geometry ---
  const rOuterPx = computeOuterRadiusPx(framing.radius, framing)
  const rInnerIdeal = computeInnerRadiusPx({
    radius: framing.radius,
    physics,
    framing,
    ignoreInnerOverride: true,
  })

  const explicitInnerPx =
    framing.radiusInnerPx ??
    (familyOverrides.cards?.innerRadius !== undefined
      ? Math.max(0, parseLength(familyOverrides.cards.innerRadius, "px", 0))
      : undefined)

  if (explicitInnerPx !== undefined) {
    if (rOuterPx === 0 && explicitInnerPx > 0) {
      findings.push({
        id: "law-3-zero-guard",
        law: 3,
        severity: "warn",
        title: "Rounded inner corners inside sharp container",
        message:
          "When outer radius is 0px, inner radius should stay 0px (DaisyUI zero guard).",
        autoFixable: true,
      })
    }
    if (explicitInnerPx > rOuterPx) {
      findings.push({
        id: "law-3-radius-inversion",
        law: 3,
        severity: "error",
        title: "Inner corner radius exceeds outer radius",
        message:
          "Nested surfaces should have a tighter or equal corner radius than their outer container.",
        autoFixable: true,
      })
    } else if (
      physics.radiusMode === "concentric" &&
      Math.abs(explicitInnerPx - rInnerIdeal) > 4
    ) {
      findings.push({
        id: "law-3-concentric-drift",
        law: 3,
        severity: "warn",
        title: "Inner radius drifts from concentric target",
        message: `Inner radius (${formatCssNumber(explicitInnerPx)}px) diverges by more than 4px from concentric ideal (${formatCssNumber(rInnerIdeal)}px).`,
        autoFixable: false,
      })
    }
  }

  if (framing.controlShape === "pill" && familyOverrides.fields?.radius) {
    const fieldRadiusPx = parseLength(familyOverrides.fields.radius, "px", 0)
    if (fieldRadiusPx > 16) {
      findings.push({
        id: "law-3-textarea-pill",
        law: 3,
        severity: "warn",
        title: "Field radius exceeds 16px textarea cap",
        message:
          "Multi-line textareas clip awkwardly above 16px under pill Control Shape.",
        autoFixable: false,
      })
    }
  }

  // --- Law 4: Dark Elevation, Chroma Clamp, Anti-Halation, Yellow Ink & Black-Floor Well ---
  if (mode === "dark") {
    if (
      lBg < 0.16 &&
      physics.darkElevation === "shadow" &&
      Math.abs(lCard - lBg) < 0.04 &&
      physics.specularRim === "off" &&
      !borderVisCardBg
    ) {
      findings.push({
        id: "law-4-dark-elevation",
        law: 4,
        severity: "error",
        title: "Dark shadows disappear on near-black canvas",
        message:
          "Below OKLCH L=0.16, dark drop shadows are invisible; use luminance-step or border-rim Dark Elevation.",
        autoFixable: true,
      })
    }

    if (
      cardRgb &&
      lCard < lBg - 0.02 &&
      !borderVisCardBg &&
      physics.specularRim === "off"
    ) {
      findings.push({
        id: "law-4-dark-inversion",
        law: 4,
        severity: "warn",
        title: "Dark cards sit darker than canvas without rim",
        message:
          "Elevated dark surfaces usually step lighter than the canvas, or carry a subtle border/specular rim.",
        autoFixable: false,
      })
    }

    if (lBg < 0.3) {
      for (const key of CHROMATIC_DARK_TOKENS) {
        const raw = modeColors[key]
        if (!raw) continue
        const parsed = parseColorCached(raw, cache)
        if (!parsed.valid) continue
        if (parsed.oklch.c > 0.25) {
          const cMax = cMaxInSrgb(parsed.oklch.l, parsed.oklch.h)
          if (cMax > 0 && parsed.oklch.c / cMax >= 0.96) {
            findings.push({
              id: "law-4-chroma-clamp",
              law: 4,
              severity: "warn",
              title: `High-chroma bloom on ${key} in dark mode`,
              message: `Dark-mode ${key} sits on the sRGB gamut edge (C=${parsed.oklch.c.toFixed(2)}); softening chroma reduces neon halation.`,
              autoFixable: true,
              targetToken: key,
            })
          }
        }
      }
    }

    if (modeColors.foreground) {
      const fgRgb = resolveToCompositedSrgb(
        modeColors.foreground,
        canvasRgb,
        cache
      ).rgb
      const lFg = srgbToOklch(fgRgb).l
      if (lBg <= 0.05 && lFg >= 0.99) {
        findings.push({
          id: "law-4-anti-halation",
          law: 4,
          severity: "warn",
          title: "Pure white on pure black triggers halation",
          message:
            "Soften dark-mode foreground to OKLCH L <= 0.95 or lift background to L >= 0.12 to reduce eye strain.",
          autoFixable: false,
          targetToken: "foreground",
        })
      }
    }

    if (lBg < 0.16 && wellRgb) {
      const wellShadow = derived.properties["--inset-shadow-well"] ?? ""
      const aoMatch = /oklch\(\s*0\s+0\s+0\s*\/\s*([\d.]+)\s*\)/i.exec(
        wellShadow
      )
      const aoAlpha = aoMatch ? Number.parseFloat(aoMatch[1]!) : 0
      const wellDisabled =
        !wellShadow ||
        wellShadow === "none" ||
        wellShadow === "0 0 #0000" ||
        aoAlpha < 0.65
      if (wellDisabled && !isBorderVisible(wellRgb, canvasRgb, sepCtx)) {
        findings.push({
          id: "law-4-black-floor-well",
          law: 4,
          severity: "warn",
          title: "Sunken well lacks black-floor AO compensation",
          message:
            "Near-black canvases need inner ambient occlusion alpha >= 0.65 or a visible well border.",
          autoFixable: false,
        })
      }
    }
  }

  for (const [bgKey, fgKey] of YELLOW_INK_PAIRS) {
    const rawBg = modeColors[bgKey]
    const rawFg = modeColors[fgKey]
    if (!rawBg || !rawFg) continue
    const bgRgb = resolveToCompositedSrgb(rawBg, canvasRgb, cache).rgb
    const fgRgb = resolveToCompositedSrgb(rawFg, bgRgb, cache).rgb
    if (violatesYellowInkRule(bgRgb, fgRgb, color.contrastLevel)) {
      findings.push({
        id: "law-4-yellow-ink",
        law: 4,
        severity: "error",
        title: `Bright yellow ${bgKey} requires dark ink`,
        message: `High-luminance yellow fills (${bgKey}) need crisp dark ink (L <= 0.18) on ${fgKey}.`,
        autoFixable: true,
        targetToken: fgKey,
      })
    }
  }

  // --- Visual Weight Budget (`W`) non-blocking nudges ---
  if (visualWeight.total > VISUAL_WEIGHT_BUDGET.OVERLOAD_NUDGE) {
    findings.push({
      id: "visual-weight-overload",
      law: "weight",
      severity: "warn",
      title: `Visual Weight Budget W = ${visualWeight.total.toFixed(2)} exceeds 4.5`,
      message:
        "Stacked relief effects exceed visual restraint (sweet spot 1.0–4.0); use 1-click Harmonize to trim back to <= 4.0.",
      autoFixable: true,
    })
  } else if (
    visualWeight.total < VISUAL_WEIGHT_BUDGET.MIN_TONAL_ONLY &&
    framing.envelope !== "open" &&
    Math.abs(lCard - lBg) < dMin
  ) {
    findings.push({
      id: "visual-weight-underload",
      law: "weight",
      severity: "warn",
      title: `Visual Weight Budget W = ${visualWeight.total.toFixed(2)} is very low`,
      message:
        "With W < 0.5 and low tonal step between cards and background, add subtle tonal separation or a hairline border.",
      autoFixable: true,
    })
  }

  return findings
}

const guardrailsCache = new WeakMap<
  ThemeState,
  Partial<Record<ThemeMode, GuardrailsReport>>
>()

function buildGuardrailsReport(
  themeState: ThemeState,
  mode: ThemeMode,
  options?: GuardrailsEvaluationOptions
): GuardrailsReport {
  const cache = createColorParseCache()
  const physics = resolveEffectivePhysics(themeState)
  const modeColors = displayedModeColors(themeState, mode)

  const contrastResults = checkThemeContrast(modeColors, {
    mode,
    contrastLevel: themeState.color.contrastLevel,
    fieldFill: themeState.finish.fieldFill,
    material: physics.material,
    parseCache: cache,
  })

  const visualWeight = computeVisualWeight(themeState)
  const physicsFindings = evaluatePhysicsLaws(
    themeState,
    mode,
    visualWeight,
    cache,
    options
  )

  let textFailCount = 0
  let nonTextFailCount = 0
  let advisoryCount = 0

  for (const result of contrastResults) {
    if (result.tier === "required" && !result.passes) {
      if (result.category === "text") textFailCount++
      else nonTextFailCount++
    } else if (result.tier === "advisory" && !result.passes) {
      advisoryCount++
    } else if (result.apcaAdvisoryBelowTarget) {
      advisoryCount++
    }
  }

  let physicsErrorCount = 0
  for (const finding of physicsFindings) {
    if (finding.severity === "error") physicsErrorCount++
    else advisoryCount++
  }

  const blockingCount = textFailCount + nonTextFailCount + physicsErrorCount
  const status: GuardrailsStatus =
    blockingCount > 0 ? "error" : advisoryCount > 0 ? "warn" : "ok"

  const canHarmonize =
    physicsErrorCount > 0 ||
    visualWeight.total > VISUAL_WEIGHT_BUDGET.OVERLOAD_NUDGE
  const canFixContrast = textFailCount + nonTextFailCount > 0

  return Object.freeze({
    mode,
    contrastLevel: themeState.color.contrastLevel,
    contrastResults: Object.freeze(contrastResults),
    physicsFindings: Object.freeze(physicsFindings),
    visualWeight,
    summary: Object.freeze({
      blockingCount,
      textFailCount,
      nonTextFailCount,
      physicsErrorCount,
      advisoryCount,
      visualWeight: visualWeight.total,
      status,
    }),
    canHarmonize,
    canFixContrast,
  })
}

export function evaluateGuardrails(
  themeState: ThemeState,
  mode: ThemeMode = themeState.currentMode,
  options?: GuardrailsEvaluationOptions
): GuardrailsReport {
  if (!options?.previewDepth) {
    const existing = guardrailsCache.get(themeState)
    const cached = existing?.[mode]
    if (cached) return cached

    const report = buildGuardrailsReport(themeState, mode)
    guardrailsCache.set(themeState, { ...existing, [mode]: report })
    return report
  }

  return buildGuardrailsReport(themeState, mode, options)
}

// --- Deterministic 2-Phase Idempotent 1-Click Harmonize ---------------------

type FinishPinKey = Exclude<
  keyof ThemeFinishDomain,
  "profile" | "fieldFill" | "shadows"
>

function cloneFamilyOverrides(
  familyOverrides: ThemeFamilyOverrides
): Record<string, Record<string, unknown>> {
  const out: Record<string, Record<string, unknown>> = {}
  for (const [id, values] of Object.entries(familyOverrides)) {
    if (values) out[id] = { ...values }
  }
  return out
}

function formatPxValue(px: number): string {
  const rounded = Math.round(px * 2) / 2
  const normalized = Object.is(rounded, -0) ? 0 : rounded
  return `${formatCssNumber(normalized, 1)}px`
}

const BORDER_PAIR_SPEC: ContrastPairSpec = {
  id: "border/bg",
  fg: "border",
  bg: "background",
  bgKind: "token",
  label: "Container Border on Background",
  category: "non-text",
  autoFixTarget: "border",
  apcaTargetStandard: 15,
  apcaTargetHigh: 30,
}

const YELLOW_PAIR_SPECS: ReadonlyMap<string, ContrastPairSpec> = new Map(
  CONTRAST_PAIR_CATALOG.map((spec) => [spec.fg, spec])
)

export function harmonizeTheme(
  themeState: ThemeState,
  mode: ThemeMode = themeState.currentMode
): ThemeState {
  const initialReport = evaluateGuardrails(themeState, mode)
  if (!initialReport.canHarmonize) return themeState

  const defaults = resolveFinishDefaults(themeState)
  const finish: ThemeFinishDomain = {
    ...themeState.finish,
    ...(themeState.finish.shadows
      ? {
          shadows: {
            ...themeState.finish.shadows,
            light: { ...themeState.finish.shadows.light },
            dark: { ...themeState.finish.shadows.dark },
          },
        }
      : {}),
  }
  const framing: ThemeFramingDomain = { ...themeState.framing }
  const families = cloneFamilyOverrides(themeState.familyOverrides)
  let lightColors: ThemeColorTokens = { ...themeState.color.light }
  let darkColors: ThemeColorTokens = { ...themeState.color.dark }
  let changed = false

  const activeColors = () => (mode === "dark" ? darkColors : lightColors)
  const workingState = (): ThemeState => ({
    ...themeState,
    color: { ...themeState.color, light: lightColors, dark: darkColors },
    framing,
    finish,
  })
  const currentPhysics = () => resolveEffectivePhysics(workingState())
  const currentWeight = () => computeVisualWeight(workingState())

  const setModeColor = (token: string, value: string) => {
    if (mode === "dark") {
      if (darkColors[token] !== value) {
        darkColors = { ...darkColors, [token]: value }
        changed = true
      }
    } else if (lightColors[token] !== value) {
      lightColors = { ...lightColors, [token]: value }
      changed = true
    }
  }

  const setShadowOffset = (axis: "offsetX" | "offsetY", value: string) => {
    if (!finish.shadows) return
    const nextShadows: CustomShadowScale = finish.shadows
    if (nextShadows[axis] !== value || nextShadows[mode][axis] !== undefined) {
      nextShadows[axis] = value
      delete nextShadows[mode][axis]
      changed = true
    }
  }

  const setFinishPin = <K extends FinishPinKey>(
    key: K,
    value: ThemeFinishDomain[K]
  ) => {
    const before = finish[key]
    if (
      key in defaults &&
      (defaults as unknown as Record<string, unknown>)[key] === value
    ) {
      if (Object.hasOwn(finish, key)) {
        delete finish[key]
        changed = true
      }
    } else if (before !== value) {
      finish[key] = value
      changed = true
    }
  }

  const delFinishPin = (key: FinishPinKey) => {
    if (Object.hasOwn(finish, key)) {
      delete finish[key]
      changed = true
    }
  }

  const cache = createColorParseCache()

  // === Phase 1: Resolve all hard physical contradictions ===

  // 1. law-2-sunken-portal
  if (families.overlays) {
    if ("depth" in families.overlays) {
      delete families.overlays.depth
      changed = true
    }
    const overlayShadow = resolveModeString(
      families.overlays.shadow as ModeScopedValue | undefined,
      mode
    )
    if (hasInsetShadow(overlayShadow)) {
      delete families.overlays.shadow
      changed = true
    }
  }

  // 2. law-2-glass-on-glass
  if (
    hasGlassOnGlassOverride(
      currentPhysics(),
      finish,
      families as ThemeFamilyOverrides,
      mode,
      cache
    ) &&
    families.cards
  ) {
    if ("material" in families.cards) {
      delete families.cards.material
      changed = true
    }
    const cardBg = resolveModeString(
      families.cards.bg as ModeScopedValue | undefined,
      mode
    )
    if (isTranslucentColorValue(cardBg, cache)) {
      delete families.cards.bg
      changed = true
    }
  }

  // 3. law-2-false-signifier
  for (const familyId of PASSIVE_CONTAINER_FAMILIES) {
    const family = families[familyId]
    if (!family) continue
    for (const badKey of ["controlBevel", "bevel", "stateResponse"] as const) {
      if (badKey in family) {
        delete family[badKey]
        changed = true
      }
    }
  }

  // 4. law-2-hard-glass
  {
    const p = currentPhysics()
    if (hasTranslucentMaterial(p, finish)) {
      if (isHardElevationActive(p, finish)) {
        setFinishPin("elevation", "diffused")
        delFinishPin("elevationStrengthPct")
        delFinishPin("elevationDepthPx")
      }
      const angle = resolveLightAngleDeg(p, finish)
      if (isObliqueLight(angle)) {
        setFinishPin("lightAngle", "overhead")
        delFinishPin("lightAngleDeg")
        if (finish.shadows) {
          const shadowInputs = resolveModeShadowInputs(finish.shadows, mode)
          if (parseLength(shadowInputs.offsetX, "px", 0) !== 0) {
            setShadowOffset("offsetX", "0px")
          }
        }
      }
    }
  }

  // 5. law-2-pillow-conflict
  {
    const p = currentPhysics()
    const pillow =
      p.surfaceContour === "pillow" ||
      (finish.contourStrengthPct !== undefined &&
        finish.contourStrengthPct >= 25)
    if (
      pillow &&
      (finish.profile === "flat" ||
        hasSunkenFamilyOverride(families as ThemeFamilyOverrides, mode))
    ) {
      setFinishPin("surfaceContour", "flat")
      delFinishPin("contourStrengthPct")
    }
  }

  // 6. law-2-sunken-graphic
  {
    const p = currentPhysics()
    if (finish.profile === "graphic" || isHardElevationActive(p, finish)) {
      for (const family of Object.values(families)) {
        if ("depth" in family && family.depth === "sunken") {
          delete family.depth
          changed = true
        }
      }
      if (
        families.cards &&
        hasInsetShadow(
          resolveModeString(
            families.cards.shadow as ModeScopedValue | undefined,
            mode
          )
        )
      ) {
        delete families.cards.shadow
        changed = true
      }
    }
  }

  // 7. law-2-angle-desync
  if (finish.shadows) {
    const p = currentPhysics()
    let angle = resolveLightAngleDeg(p, finish)
    if (
      finish.lightAngleDeg !== undefined &&
      Math.cos(((180 - angle) * Math.PI) / 180) < 0
    ) {
      delFinishPin("lightAngleDeg")
      angle = resolveLightAngleDeg(currentPhysics(), finish)
    }
    const shadowInputs = resolveModeShadowInputs(finish.shadows, mode)
    const dx = parseLength(shadowInputs.offsetX, "px", 0)
    const dy = parseLength(shadowInputs.offsetY, "px", 0)
    const r = Math.hypot(dx, dy)
    if (r >= 1) {
      const bottomLit = dy < -0.5
      const mismatch =
        (p.controlBevel !== "none" || p.specularRim !== "off") &&
        angularDistanceDeg(shadowVectorAngleDeg(dx, dy), angle) > 25
      if (bottomLit || mismatch) {
        const rad = ((180 - angle) * Math.PI) / 180
        const mag = Math.max(1, r)
        setShadowOffset("offsetX", formatPxValue(mag * Math.sin(rad)))
        setShadowOffset("offsetY", formatPxValue(mag * Math.cos(rad)))
      }
    }
  }

  // 8. law-3-radius-inversion / law-3-zero-guard
  {
    const rOuterPx = computeOuterRadiusPx(framing.radius, framing)
    if (
      framing.radiusInnerPx !== undefined &&
      (framing.radiusInnerPx > rOuterPx ||
        (rOuterPx === 0 && framing.radiusInnerPx > 0))
    ) {
      delete framing.radiusInnerPx
      changed = true
    }
    if (families.cards?.innerRadius !== undefined) {
      const innerPx = parseLength(String(families.cards.innerRadius), "px", 0)
      if (innerPx > rOuterPx || (rOuterPx === 0 && innerPx > 0)) {
        delete families.cards.innerRadius
        changed = true
      }
    }
  }

  // 9. law-4-yellow-ink, law-4-dark-elevation, & law-1-separation
  {
    const curColors = activeColors()
    const { canvasRgb, cardRgb, trayRgb } = resolveDerivedSurfaces(
      curColors,
      mode,
      currentPhysics().material,
      cache
    )
    const lBg = srgbToOklch(canvasRgb).l
    const lCard = cardRgb ? srgbToOklch(cardRgb).l : lBg

    for (const [bgKey, fgKey] of YELLOW_INK_PAIRS) {
      const rawBg = curColors[bgKey]
      const rawFg = curColors[fgKey]
      if (!rawBg || !rawFg) continue
      const bgRgb = resolveToCompositedSrgb(rawBg, canvasRgb, cache).rgb
      const fgRgb = resolveToCompositedSrgb(rawFg, bgRgb, cache).rgb
      if (violatesYellowInkRule(bgRgb, fgRgb, themeState.color.contrastLevel)) {
        const spec = YELLOW_PAIR_SPECS.get(fgKey)
        if (spec) {
          const fix = computeContrastAutoFix(spec, curColors, {
            mode,
            contrastLevel: themeState.color.contrastLevel,
          })
          if (fix) setModeColor(fgKey, fix.nextValue)
        }
      }
    }

    const p = currentPhysics()
    const sepCtx: SeparationContext = {
      mode,
      contrastLevel: themeState.color.contrastLevel,
      physics: p,
      finish,
      borderRaw: activeColors().border,
      cache,
    }

    const darkElevBroken =
      mode === "dark" &&
      lBg < 0.16 &&
      p.darkElevation === "shadow" &&
      Math.abs(lCard - lBg) < 0.04 &&
      p.specularRim === "off" &&
      (!cardRgb || !isBorderVisible(cardRgb, canvasRgb, sepCtx))

    const law1Broken =
      framing.envelope !== "open" &&
      cardRgb !== null &&
      (framing.envelope === "nested" && trayRgb
        ? !hasFigureGroundSeparation(trayRgb, canvasRgb, sepCtx) ||
          !hasFigureGroundSeparation(cardRgb, trayRgb, sepCtx)
        : !hasFigureGroundSeparation(cardRgb, canvasRgb, sepCtx))

    if (darkElevBroken) {
      setFinishPin("darkElevation", "border-rim")
      if (currentPhysics().specularRim === "off") {
        setFinishPin("specularRim", "subtle")
        delFinishPin("specularIntensityPct")
      }
      setFinishPin("borderStyle", "hairline-ring")
      setFinishPin("borderWidth", "0px")
      delFinishPin("borderOpacityPct")
    } else if (law1Broken) {
      setFinishPin("borderStyle", "hairline-ring")
      setFinishPin("borderWidth", "0px")
      delFinishPin("borderOpacityPct")
    }

    if (darkElevBroken || law1Broken) {
      const updatedSepCtx: SeparationContext = {
        mode,
        contrastLevel: themeState.color.contrastLevel,
        physics: currentPhysics(),
        finish,
        borderRaw: activeColors().border,
        cache,
      }
      if (cardRgb && !isBorderVisible(cardRgb, canvasRgb, updatedSepCtx)) {
        const borderFix = computeContrastAutoFix(
          BORDER_PAIR_SPEC,
          activeColors(),
          {
            mode,
            contrastLevel: themeState.color.contrastLevel,
            targetRatioOverride: 1.2,
          }
        )
        if (borderFix) setModeColor("border", borderFix.nextValue)
      }
    }
  }

  // === Phase 2: Trim Visual Weight Budget W into <= 4.0 (runs ONLY if W > 4.5) ===
  if (currentWeight().total > VISUAL_WEIGHT_BUDGET.OVERLOAD_NUDGE) {
    const done = () =>
      currentWeight().total <= VISUAL_WEIGHT_BUDGET.SWEET_SPOT_MAX

    if (!done() && currentWeight().contour > 0) {
      setFinishPin("surfaceContour", "flat")
      delFinishPin("contourStrengthPct")
    }
    if (
      !done() &&
      (currentPhysics().specularRim === "crisp" ||
        (finish.specularIntensityPct ?? 0) > 45)
    ) {
      setFinishPin("specularRim", "subtle")
      delFinishPin("specularIntensityPct")
    }
    if (
      !done() &&
      (currentPhysics().material === "liquid-glass" ||
        (finish.glassBlurPx ?? 0) > 14)
    ) {
      setFinishPin("material", "frosted")
      delFinishPin("glassBlurPx")
    }
    if (
      !done() &&
      (currentPhysics().controlBevel === "press" ||
        currentPhysics().controlBevel === "machined" ||
        (finish.bevelDepthPct ?? 0) > 50)
    ) {
      setFinishPin("controlBevel", "subtle")
      delFinishPin("bevelDepthPct")
    }
    if (
      !done() &&
      (currentPhysics().elevation === "hard" ||
        currentPhysics().elevation === "diffused" ||
        currentPhysics().elevation === "stepped" ||
        (finish.elevationStrengthPct ?? 0) > 120 ||
        (finish.elevationDepthPx ?? 0) > 4)
    ) {
      setFinishPin("elevation", "soft")
      delFinishPin("elevationStrengthPct")
      delFinishPin("elevationDepthPx")
    }
    if (!done() && currentWeight().material > 0) {
      setFinishPin("material", "opaque")
      delFinishPin("glassBlurPx")
    }
    if (!done() && currentWeight().specular > 0) {
      const trialFinish: ThemeFinishDomain = {
        ...finish,
        specularRim: "off",
      }
      delete trialFinish.specularIntensityPct
      const trialPhysics = resolveEffectivePhysics({
        ...workingState(),
        finish: trialFinish,
      })
      const { canvasRgb, cardRgb } = resolveDerivedSurfaces(
        activeColors(),
        mode,
        trialPhysics.material,
        cache
      )
      const trialSepCtx: SeparationContext = {
        mode,
        contrastLevel: themeState.color.contrastLevel,
        physics: trialPhysics,
        finish: trialFinish,
        borderRaw: activeColors().border,
        cache,
      }
      const safeToDropSpecular =
        framing.envelope === "open" ||
        !cardRgb ||
        hasFigureGroundSeparation(cardRgb, canvasRgb, trialSepCtx)
      if (safeToDropSpecular) {
        setFinishPin("specularRim", "off")
        delFinishPin("specularIntensityPct")
      }
    }
    if (!done() && currentWeight().bevel > 0) {
      setFinishPin("controlBevel", "none")
      delFinishPin("bevelDepthPct")
    }
    if (
      !done() &&
      (currentWeight().border > 1.0 ||
        parseLength(currentPhysics().borderWidth, "px", 0) > 1 ||
        (finish.borderOpacityPct ?? 0) > 40)
    ) {
      setFinishPin("borderWidth", "1px")
      setFinishPin("borderStyle", "solid")
      delFinishPin("borderOpacityPct")
    }
  }

  if (!changed) return themeState

  return {
    ...themeState,
    color: {
      ...themeState.color,
      light: lightColors,
      dark: darkColors,
    },
    framing: pruneFramingDomain(framing),
    finish: pruneFinishDomain(finish),
    familyOverrides: pruneFamilyOverrides(families as ThemeFamilyOverrides),
  }
}

function formatDiffValue(value: unknown): string {
  if (value === undefined) return "auto"
  if (typeof value === "string") return value
  if (typeof value === "number") return String(value)
  if (typeof value === "object" && value !== null) {
    const obj = value as Record<string, unknown>
    if ("offsetX" in obj || "offsetY" in obj) {
      return `${String(obj.offsetX ?? "0px")} ${String(obj.offsetY ?? "0px")}`
    }
    if ("light" in obj || "dark" in obj) {
      const parts: string[] = []
      if (typeof obj.light === "string") parts.push(`L:${obj.light}`)
      if (typeof obj.dark === "string") parts.push(`D:${obj.dark}`)
      return parts.join(" / ") || "auto"
    }
  }
  return String(value)
}

const FINISH_DIFF_LABELS: Readonly<Record<string, string>> = {
  profile: "Finish profile",
  elevation: "Elevation",
  elevationStrengthPct: "Elevation strength (%)",
  elevationDepthPx: "Elevation depth (px)",
  material: "Material",
  glassBlurPx: "Glass blur (px)",
  surfaceContour: "Surface contour",
  contourStrengthPct: "Contour strength (%)",
  controlBevel: "Control bevel",
  bevelDepthPct: "Bevel depth (%)",
  specularRim: "Specular rim",
  specularIntensityPct: "Specular intensity (%)",
  lightAngle: "Light angle",
  lightAngleDeg: "Light angle (deg)",
  darkElevation: "Dark elevation",
  borderStyle: "Border style",
  borderWidth: "Border width",
  borderOpacityPct: "Border opacity (%)",
  shadows: "Shadow offset",
}

const FRAMING_DIFF_LABELS: Readonly<Record<string, string>> = {
  radiusOuterPx: "Outer radius (px)",
  radiusInnerPx: "Inner radius (px)",
  radiusMode: "Radius mode",
  controlShape: "Control shape",
}

function buildHarmonizePatchAndDiffs(
  themeState: ThemeState,
  next: ThemeState
): { patch: HarmonizePatch; diffs: HarmonizeDiffItem[] } {
  const diffs: HarmonizeDiffItem[] = []
  const lightDiff: Record<string, string> = {}
  const darkDiff: Record<string, string> = {}

  for (const [key, value] of Object.entries(next.color.light)) {
    const prevVal = themeState.color.light[key]
    if (value !== undefined && value !== prevVal) {
      lightDiff[key] = value
      diffs.push({
        label: `Light --${key}`,
        before: prevVal ?? "unset",
        after: value,
      })
    }
  }
  for (const [key, value] of Object.entries(next.color.dark)) {
    const prevVal = themeState.color.dark[key]
    if (value !== undefined && value !== prevVal) {
      darkDiff[key] = value
      diffs.push({
        label: `Dark --${key}`,
        before: prevVal ?? "unset",
        after: value,
      })
    }
  }

  const framingDiff: Record<string, unknown> = {}
  let hasFramingDiff = false
  for (const key of new Set([
    ...Object.keys(themeState.framing),
    ...Object.keys(next.framing),
  ])) {
    const prevVal = (themeState.framing as unknown as Record<string, unknown>)[
      key
    ]
    const nextVal = (next.framing as unknown as Record<string, unknown>)[key]
    if (prevVal !== nextVal) {
      framingDiff[key] = nextVal
      hasFramingDiff = true
      diffs.push({
        label: FRAMING_DIFF_LABELS[key] ?? `Framing ${key}`,
        before: formatDiffValue(prevVal),
        after: formatDiffValue(nextVal),
      })
    }
  }

  const finishDiff: Record<string, unknown> = {}
  let hasFinishDiff = false
  for (const key of new Set([
    ...Object.keys(themeState.finish),
    ...Object.keys(next.finish),
  ])) {
    const prevVal = (themeState.finish as unknown as Record<string, unknown>)[
      key
    ]
    const nextVal = (next.finish as unknown as Record<string, unknown>)[key]
    if (prevVal !== nextVal) {
      finishDiff[key] = nextVal
      hasFinishDiff = true
      const beforeStr = formatDiffValue(prevVal)
      const afterStr = formatDiffValue(nextVal)
      diffs.push({
        label: FINISH_DIFF_LABELS[key] ?? `Finish ${key}`,
        before: beforeStr,
        after: afterStr === beforeStr ? "aligned" : afterStr,
      })
    }
  }

  const familyPatch: Record<string, Record<string, unknown> | undefined> = {}
  let hasFamilyDiff = false
  const allFamilyIds = new Set<ComponentFamilyId>([
    ...(Object.keys(themeState.familyOverrides) as ComponentFamilyId[]),
    ...(Object.keys(next.familyOverrides) as ComponentFamilyId[]),
  ])
  for (const familyId of allFamilyIds) {
    const prevFam = themeState.familyOverrides[familyId] as
      Record<string, unknown> | undefined
    const nextFam = next.familyOverrides[familyId] as
      Record<string, unknown> | undefined
    if (!nextFam && prevFam) {
      familyPatch[familyId] = undefined
      hasFamilyDiff = true
      for (const [k, v] of Object.entries(prevFam)) {
        diffs.push({
          label: `${familyId}.${k}`,
          before: formatDiffValue(v),
          after: "inherited",
        })
      }
      continue
    }
    if (nextFam) {
      const diff: Record<string, unknown> = {}
      let famChanged = false
      for (const key of Object.keys(prevFam ?? {})) {
        if (!Object.hasOwn(nextFam, key)) {
          diff[key] = undefined
          famChanged = true
          diffs.push({
            label: `${familyId}.${key}`,
            before: formatDiffValue(prevFam?.[key]),
            after: "inherited",
          })
        }
      }
      for (const [key, value] of Object.entries(nextFam)) {
        if (prevFam?.[key] !== value) {
          diff[key] = value
          famChanged = true
          diffs.push({
            label: `${familyId}.${key}`,
            before: formatDiffValue(prevFam?.[key]),
            after: formatDiffValue(value),
          })
        }
      }
      if (famChanged) {
        familyPatch[familyId] = diff
        hasFamilyDiff = true
      }
    }
  }

  const hasLight = Object.keys(lightDiff).length > 0
  const hasDark = Object.keys(darkDiff).length > 0

  const patch: HarmonizePatch = {
    ...(hasLight || hasDark
      ? {
          color: {
            ...(hasLight ? { light: lightDiff } : {}),
            ...(hasDark ? { dark: darkDiff } : {}),
          },
        }
      : {}),
    ...(hasFramingDiff
      ? { framing: framingDiff as HarmonizePatch["framing"] }
      : {}),
    ...(hasFinishDiff
      ? { finish: finishDiff as HarmonizePatch["finish"] }
      : {}),
    ...(hasFamilyDiff
      ? { familyOverrides: familyPatch as HarmonizePatch["familyOverrides"] }
      : {}),
  }

  return { patch, diffs }
}

export function computeHarmonizePatch(
  themeState: ThemeState,
  mode: ThemeMode = themeState.currentMode
): HarmonizePatch | null {
  const next = harmonizeTheme(themeState, mode)
  if (next === themeState) return null
  return buildHarmonizePatchAndDiffs(themeState, next).patch
}

/**
 * Compute an ephemeral live preview of 1-click Harmonize with explicit before ->
 * after diffs and Visual Weight Budget (`W`) deltas. Designed to feed directly
 * into `EditorStore.setPreviewThemeState(preview.previewState)` with zero
 * undo history or storage writes until committed via `applyHarmonizePatch`.
 */
export function computeHarmonizePreview(
  themeState: ThemeState,
  mode: ThemeMode = themeState.currentMode
): GuardrailsHarmonizePreview | null {
  const next = harmonizeTheme(themeState, mode)
  if (next === themeState) return null
  const { patch, diffs } = buildHarmonizePatchAndDiffs(themeState, next)
  const weightBefore = computeVisualWeight(themeState).total
  const weightAfter = computeVisualWeight(next).total
  return Object.freeze({
    patch,
    previewState: next,
    diffs: Object.freeze(diffs),
    weightBefore,
    weightAfter,
  })
}

export function computeSingleContrastFixPatch(
  pair: ContrastPairSpec,
  themeState: ThemeState,
  mode: ThemeMode = themeState.currentMode
): HarmonizePatch | null {
  const physics = resolveEffectivePhysics(themeState)
  const fix = computeContrastAutoFix(
    pair,
    displayedModeColors(themeState, mode),
    {
      mode,
      contrastLevel: themeState.color.contrastLevel,
      fieldFill: themeState.finish.fieldFill,
      material: physics.material,
    }
  )
  if (!fix || fix.nextValue === fix.previousValue) return null
  return {
    color: {
      [mode]: { [fix.token]: fix.nextValue },
    },
  }
}

export function computeContrastFixAllPatch(
  themeState: ThemeState,
  mode: ThemeMode = themeState.currentMode,
  options?: { readonly includeAdvisory?: boolean }
): HarmonizePatch | null {
  const report = evaluateGuardrails(themeState, mode)
  const physics = resolveEffectivePhysics(themeState)
  const { modeStyles } = computeAllContrastFixes(
    report.contrastResults as readonly ContrastResult[],
    displayedModeColors(themeState, mode),
    {
      mode,
      contrastLevel: themeState.color.contrastLevel,
      fieldFill: themeState.finish.fieldFill,
      material: physics.material,
      includeAdvisory: options?.includeAdvisory,
    }
  )
  if (Object.keys(modeStyles).length === 0) return null
  return {
    color: {
      [mode]: modeStyles,
    },
  }
}
