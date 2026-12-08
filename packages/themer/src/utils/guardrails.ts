// Live Guardrails engine: WeakMap-memoized evaluation combining the 29-pair
// WCAG 2.2 + SC 1.4.11 + advisory beta APCA contrast audit, all 4 Physical
// Laws + Norman Anti-False-Signifier rule, Visual Weight Budget (`W`), and
// deterministic 2-phase idempotent 1-click Harmonize.
//
// Contract:
// - Pure `utils` layer module importing only `config`, `types`, and sibling
//   `utils` (ADR 0003).
// - Zero `JSON.stringify` calls; memoizes `evaluateGuardrails(themeState, mode)`
//   in a module-level `WeakMap<ThemeEditorState, ...>` and deduplicates colour
//   parses per evaluation via one `ColorParseCache`.
// - Visual Weight Budget uses symbol `W` (GLOSSARY.md); `W > 4.5` is strictly
//   a non-blocking advisory nudge and NEVER increments `blockingCount`.
// - `harmonizeTheme` is strictly idempotent (`harmonizeTheme(h, m) === h`) and
//   `computeHarmonizePatch` produces a minimal `HarmonizePatch` for atomic
//   single-undo commits via `EditorStore.applyHarmonizePatch`.

import * as culori from "culori"
import { VISUAL_WEIGHT_BUDGET, WCAG_CONTRAST } from "../config/constants"
import {
  pruneExpertOverrides,
  pruneFamilyOverrides,
} from "../config/theme-normalization"
import type {
  ComponentFamilyId,
  ContrastLevel,
  ContrastPairSpec,
  ContrastResult,
  Elevation,
  GuardrailsReport,
  GuardrailsStatus,
  HarmonizePatch,
  ModeScopedValue,
  PhysicsFinding,
  ResolvedSurfacePhysics,
  SrgbTuple,
  ThemeDesignAxes,
  ThemeEditorState,
  ThemeExpertOverrides,
  ThemeFamilyOverrides,
  ThemeMode,
  ThemeOverrideKey,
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
  deriveSurfaceProperties,
  resolveEffectivePhysics,
  resolveFinishDefaults,
} from "./derive-surface"
import { formatCssNumber, parseLength } from "./length"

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
  overrides: ThemeExpertOverrides
): number {
  if (overrides.lightAngleDeg !== undefined) {
    return ((overrides.lightAngleDeg % 360) + 360) % 360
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
  overrides: ThemeExpertOverrides
): boolean {
  return (
    physics.material === "frosted" ||
    physics.material === "liquid-glass" ||
    (overrides.glassBlurPx !== undefined && overrides.glassBlurPx >= 4)
  )
}

function isHardElevationActive(
  physics: ResolvedSurfacePhysics,
  overrides: ThemeExpertOverrides
): boolean {
  if (physics.elevation !== "hard") return false
  const strength = overrides.elevationStrengthPct ?? 100
  const depth = overrides.elevationDepthPx ?? DEFAULT_ELEVATION_DEPTH_PX.hard
  return strength > 0 && depth > 0
}

function isShadowActive(
  physics: ResolvedSurfacePhysics,
  overrides: ThemeExpertOverrides
): boolean {
  if (physics.elevation === "none") return false
  const strength = overrides.elevationStrengthPct ?? 100
  const depth =
    overrides.elevationDepthPx ?? DEFAULT_ELEVATION_DEPTH_PX[physics.elevation]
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
  overrides: ThemeExpertOverrides,
  familyOverrides: ThemeFamilyOverrides,
  mode: ThemeMode,
  cache: ColorParseCache
): boolean {
  if (!hasTranslucentMaterial(physics, overrides)) return false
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
  themeState: Pick<ThemeEditorState, "axes" | "overrides">
): VisualWeightBreakdown {
  const { axes, overrides } = themeState
  const physics = resolveEffectivePhysics(axes, overrides)

  // 1. Border (`0.0`–`2.0`)
  const rawBorderWidthPx = Math.max(
    0,
    parseLength(physics.borderWidth, "px", 0)
  )
  let wBorder: number
  if (overrides.borderOpacityPct !== undefined) {
    const effWidth = effectiveBorderWidthPx(physics)
    const opacityPct = clamp(overrides.borderOpacityPct, 0, 100)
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
  } else if (rawBorderWidthPx >= 2 && axes.contrastLevel === "high") {
    wBorder = 2.0
  } else {
    wBorder = 1.0
  }

  // 2. Elevation (`0.0`–`2.2`)
  let wElevation: number
  if (
    overrides.elevationStrengthPct !== undefined ||
    overrides.elevationDepthPx !== undefined
  ) {
    const strength =
      overrides.elevationStrengthPct ?? (physics.elevation === "none" ? 0 : 100)
    const depth =
      overrides.elevationDepthPx ??
      DEFAULT_ELEVATION_DEPTH_PX[physics.elevation]
    wElevation =
      strength <= 0 || depth <= 0
        ? 0
        : Math.min(2.2, 0.9 * (strength / 100) + 1.1 * (depth / 32))
  } else {
    wElevation = W_ELEVATION[physics.elevation]
  }

  // 3. Surface Contour (`0.0`–`2.0`)
  const wContour =
    overrides.contourStrengthPct !== undefined
      ? 2.0 * (clamp(overrides.contourStrengthPct, 0, 100) / 100)
      : W_CONTOUR[physics.surfaceContour]

  // 4. Control Bevel (`0.0`–`1.5`)
  const wBevel =
    overrides.bevelDepthPct !== undefined
      ? 1.5 * (clamp(overrides.bevelDepthPct, 0, 100) / 100)
      : W_BEVEL[physics.controlBevel]

  // 5. Specular Rim (`0.0`–`1.5`)
  const wSpecular =
    overrides.specularIntensityPct !== undefined
      ? 1.5 * (clamp(overrides.specularIntensityPct, 0, 100) / 100)
      : W_SPECULAR[physics.specularRim]

  // 6. Material (`0.0`–`2.0`)
  const wMaterial =
    overrides.glassBlurPx !== undefined
      ? Math.min(2.0, 2.0 * (Math.max(0, overrides.glassBlurPx) / 24))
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
  readonly axes: ThemeDesignAxes
  readonly physics: ResolvedSurfacePhysics
  readonly overrides: ThemeExpertOverrides
  readonly borderRaw: string | undefined
  readonly cache: ColorParseCache
}

function deltaLMin(
  mode: ThemeMode,
  contrastLevel: ThemeDesignAxes["contrastLevel"]
): number {
  if (contrastLevel === "high") return 0.055
  return mode === "dark" ? 0.04 : 0.035
}

function isBorderVisible(
  surfaceRgb: SrgbTuple,
  parentRgb: SrgbTuple,
  ctx: SeparationContext
): boolean {
  const effWidth = effectiveBorderWidthPx(ctx.physics)
  const opacityPct = ctx.overrides.borderOpacityPct ?? 100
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
  // Apply continuous borderOpacityPct scaling when explicitly overridden.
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
  const dMin = deltaLMin(ctx.mode, ctx.axes.contrastLevel)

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
    isShadowActive(ctx.physics, ctx.overrides) && !shadowExcludedInDark
  if (shadowVis) return true

  const hasGlass = hasTranslucentMaterial(ctx.physics, ctx.overrides)
  const glassRim = hasGlass && (ctx.physics.specularRim !== "off" || borderVis)
  return glassRim
}

function evaluatePhysicsLaws(
  themeState: ThemeEditorState,
  mode: ThemeMode,
  visualWeight: VisualWeightBreakdown,
  cache: ColorParseCache,
  options?: GuardrailsEvaluationOptions
): PhysicsFinding[] {
  const findings: PhysicsFinding[] = []
  const { axes, overrides, familyOverrides } = themeState
  const modeStyles = themeState.styles[mode]
  const derived = deriveSurfaceProperties(themeState, mode)
  const physics = derived.physics
  const { canvasRgb, cardRgb, trayRgb, wellRgb } = resolveDerivedSurfaces(
    modeStyles,
    mode,
    physics.material,
    cache
  )

  const sepCtx: SeparationContext = {
    mode,
    axes,
    physics,
    overrides,
    borderRaw: modeStyles.border,
    cache,
  }

  const lBg = srgbToOklch(canvasRgb).l
  const lCard = cardRgb ? srgbToOklch(cardRgb).l : lBg
  const dMin = deltaLMin(mode, axes.contrastLevel)
  const borderVisCardBg = cardRgb
    ? isBorderVisible(cardRgb, canvasRgb, sepCtx)
    : false

  // --- Law 1: Figure-Ground Separation ---
  if (axes.framing !== "open" && cardRgb) {
    const law1Failed =
      axes.framing === "nested" && trayRgb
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

  if (wellRgb && modeStyles.muted) {
    const mutedRgb = resolveToCompositedSrgb(
      modeStyles.muted,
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
  const hasGlass = hasTranslucentMaterial(physics, overrides)
  const hardElev = isHardElevationActive(physics, overrides)
  const lightAngleDeg = resolveLightAngleDeg(physics, overrides)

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
    (overrides.contourStrengthPct !== undefined &&
      overrides.contourStrengthPct >= 25)
  const sunkenActive =
    options?.previewDepth === "sunken" ||
    hasSunkenFamilyOverride(familyOverrides, mode)

  if (pillowActive && (axes.finish === "flat" || sunkenActive)) {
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

  const dx = parseLength(modeStyles["shadow-offset-x"], "px", 0)
  const dy = parseLength(modeStyles["shadow-offset-y"], "px", 0)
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

  if (
    hasGlassOnGlassOverride(physics, overrides, familyOverrides, mode, cache)
  ) {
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

  if (sunkenActive && (axes.finish === "graphic" || hardElev)) {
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
  const rOuterPx =
    overrides.radiusOuterPx ??
    Math.max(0, parseLength(modeStyles.radius, "px", 10))
  const framePadPx = Math.max(0, parseLength(physics.framePad, "px", 6))
  const rawBorderWidthPx = Math.max(
    0,
    parseLength(physics.borderWidth, "px", 1)
  )
  const pEff = Math.min(framePadPx + rawBorderWidthPx, 3 * rOuterPx)
  const rInnerIdeal =
    rOuterPx === 0
      ? 0
      : physics.cornerShape === "chamfer"
        ? Math.max(Math.min(2, rOuterPx), rOuterPx - 0.586 * pEff)
        : Math.max(Math.min(2, rOuterPx), rOuterPx - pEff)

  const explicitInnerPx =
    overrides.radiusInnerPx ??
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

  if (axes.controlShape === "pill" && familyOverrides.fields?.radius) {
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
        const raw = modeStyles[key]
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

    if (modeStyles.foreground) {
      const fgRgb = resolveToCompositedSrgb(
        modeStyles.foreground,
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
    const rawBg = modeStyles[bgKey]
    const rawFg = modeStyles[fgKey]
    if (!rawBg || !rawFg) continue
    const bgRgb = resolveToCompositedSrgb(rawBg, canvasRgb, cache).rgb
    const fgRgb = resolveToCompositedSrgb(rawFg, bgRgb, cache).rgb
    if (violatesYellowInkRule(bgRgb, fgRgb, axes.contrastLevel)) {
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
    axes.framing !== "open" &&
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
  ThemeEditorState,
  Partial<Record<ThemeMode, GuardrailsReport>>
>()

function buildGuardrailsReport(
  themeState: ThemeEditorState,
  mode: ThemeMode,
  options?: GuardrailsEvaluationOptions
): GuardrailsReport {
  const cache = createColorParseCache()
  const physics = resolveEffectivePhysics(themeState.axes, themeState.overrides)

  const contrastResults = checkThemeContrast(themeState.styles[mode], {
    mode,
    contrastLevel: themeState.axes.contrastLevel,
    fieldFill: themeState.axes.fieldFill,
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
    contrastLevel: themeState.axes.contrastLevel,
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

/**
 * Evaluate the complete Live Guardrails report (29-pair WCAG 2.2 + SC 1.4.11 +
 * advisory beta APCA `Lc`, 4 Physical Laws + Anti-False-Signifier, Visual
 * Weight Budget `W`) for one `(themeState, mode)`.
 *
 * Memoized in a module-level `WeakMap` on `ThemeEditorState` identity when
 * called with default options (`0` `JSON.stringify`, single shared
 * `ColorParseCache` per evaluation).
 */
export function evaluateGuardrails(
  themeState: ThemeEditorState,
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

function setOverrideValue<K extends ThemeOverrideKey>(
  overrides: Record<string, unknown>,
  defaults: ResolvedSurfacePhysics,
  key: K,
  value: ThemeExpertOverrides[K]
): void {
  if (
    key in defaults &&
    defaults[key as keyof ResolvedSurfacePhysics] === value
  ) {
    delete overrides[key]
  } else {
    overrides[key] = value
  }
}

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

/**
 * Deterministic 2-phase idempotent Harmonize:
 * - Phase 1 resolves all hard physical contradictions (Laws 1–4 + Norman
 *   Anti-False-Signifier) in deterministic order.
 * - Phase 2 runs only when `W > 4.5` after Phase 1, trimming relief weights in
 *   fixed priority order and stopping as soon as `W <= 4.0`.
 *
 * Returns the **identical input reference** (`===`) when already harmonized,
 * guaranteeing `harmonizeTheme(harmonizeTheme(s, m), m) === harmonizeTheme(s, m)`.
 */
export function harmonizeTheme(
  themeState: ThemeEditorState,
  mode: ThemeMode = themeState.currentMode
): ThemeEditorState {
  const initialReport = evaluateGuardrails(themeState, mode)
  if (!initialReport.canHarmonize) return themeState

  const axes = themeState.axes
  const defaults = resolveFinishDefaults(axes)
  const overrides: Record<string, unknown> = { ...themeState.overrides }
  const families = cloneFamilyOverrides(themeState.familyOverrides)
  let lightStyles = { ...themeState.styles.light }
  let darkStyles = { ...themeState.styles.dark }
  let changed = false

  const activeStyles = () => (mode === "dark" ? darkStyles : lightStyles)
  const currentPhysics = () =>
    resolveEffectivePhysics(axes, overrides as ThemeExpertOverrides)
  const currentWeight = () =>
    computeVisualWeight({
      axes,
      overrides: overrides as ThemeExpertOverrides,
    })

  const setModeToken = (token: string, value: string) => {
    if (mode === "dark") {
      if (darkStyles[token] !== value) {
        darkStyles = { ...darkStyles, [token]: value }
        changed = true
      }
    } else if (lightStyles[token] !== value) {
      lightStyles = { ...lightStyles, [token]: value }
      changed = true
    }
  }

  const setCommonToken = (
    token: "shadow-offset-x" | "shadow-offset-y",
    value: string
  ) => {
    if (lightStyles[token] !== value || darkStyles[token] !== value) {
      lightStyles = { ...lightStyles, [token]: value }
      darkStyles = { ...darkStyles, [token]: value }
      changed = true
    }
  }

  const setOv = <K extends ThemeOverrideKey>(
    key: K,
    value: ThemeExpertOverrides[K]
  ) => {
    const before = overrides[key]
    setOverrideValue(overrides, defaults, key, value)
    if (overrides[key] !== before) changed = true
  }

  const delOv = (key: ThemeOverrideKey) => {
    if (Object.hasOwn(overrides, key)) {
      delete overrides[key]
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
      overrides as ThemeExpertOverrides,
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
    const ov = overrides as ThemeExpertOverrides
    if (hasTranslucentMaterial(p, ov)) {
      if (isHardElevationActive(p, ov)) {
        setOv("elevation", "diffused")
        delOv("elevationStrengthPct")
        delOv("elevationDepthPx")
      }
      const angle = resolveLightAngleDeg(p, ov)
      if (isObliqueLight(angle)) {
        setOv("lightAngle", "overhead")
        delOv("lightAngleDeg")
        if (parseLength(activeStyles()["shadow-offset-x"], "px", 0) !== 0) {
          setCommonToken("shadow-offset-x", "0px")
        }
      }
    }
  }

  // 5. law-2-pillow-conflict
  {
    const p = currentPhysics()
    const ov = overrides as ThemeExpertOverrides
    const pillow =
      p.surfaceContour === "pillow" ||
      (ov.contourStrengthPct !== undefined && ov.contourStrengthPct >= 25)
    if (
      pillow &&
      (axes.finish === "flat" ||
        hasSunkenFamilyOverride(families as ThemeFamilyOverrides, mode))
    ) {
      setOv("surfaceContour", "flat")
      delOv("contourStrengthPct")
    }
  }

  // 6. law-2-sunken-graphic
  {
    const p = currentPhysics()
    const ov = overrides as ThemeExpertOverrides
    if (axes.finish === "graphic" || isHardElevationActive(p, ov)) {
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
  {
    const p = currentPhysics()
    const ov = overrides as ThemeExpertOverrides
    let angle = resolveLightAngleDeg(p, ov)
    if (
      ov.lightAngleDeg !== undefined &&
      Math.cos(((180 - angle) * Math.PI) / 180) < 0
    ) {
      delOv("lightAngleDeg")
      angle = resolveLightAngleDeg(
        currentPhysics(),
        overrides as ThemeExpertOverrides
      )
    }
    const dx = parseLength(activeStyles()["shadow-offset-x"], "px", 0)
    const dy = parseLength(activeStyles()["shadow-offset-y"], "px", 0)
    const r = Math.hypot(dx, dy)
    if (r >= 1) {
      const bottomLit = dy < -0.5
      const mismatch =
        (p.controlBevel !== "none" || p.specularRim !== "off") &&
        angularDistanceDeg(shadowVectorAngleDeg(dx, dy), angle) > 25
      if (bottomLit || mismatch) {
        const rad = ((180 - angle) * Math.PI) / 180
        const mag = Math.max(1, r)
        setCommonToken("shadow-offset-x", formatPxValue(mag * Math.sin(rad)))
        setCommonToken("shadow-offset-y", formatPxValue(mag * Math.cos(rad)))
      }
    }
  }

  // 8. law-3-radius-inversion / law-3-zero-guard
  {
    const ov = overrides as ThemeExpertOverrides
    const rOuterPx =
      ov.radiusOuterPx ??
      Math.max(0, parseLength(activeStyles().radius, "px", 10))
    if (
      ov.radiusInnerPx !== undefined &&
      (ov.radiusInnerPx > rOuterPx || (rOuterPx === 0 && ov.radiusInnerPx > 0))
    ) {
      delOv("radiusInnerPx")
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
    const curStyles = activeStyles()
    const { canvasRgb, cardRgb, trayRgb } = resolveDerivedSurfaces(
      curStyles,
      mode,
      currentPhysics().material,
      cache
    )
    const lBg = srgbToOklch(canvasRgb).l
    const lCard = cardRgb ? srgbToOklch(cardRgb).l : lBg

    // Law 4 yellow-ink hard error: snap light ink on bright yellow to crisp dark ink.
    for (const [bgKey, fgKey] of YELLOW_INK_PAIRS) {
      const rawBg = curStyles[bgKey]
      const rawFg = curStyles[fgKey]
      if (!rawBg || !rawFg) continue
      const bgRgb = resolveToCompositedSrgb(rawBg, canvasRgb, cache).rgb
      const fgRgb = resolveToCompositedSrgb(rawFg, bgRgb, cache).rgb
      if (violatesYellowInkRule(bgRgb, fgRgb, axes.contrastLevel)) {
        const spec = YELLOW_PAIR_SPECS.get(fgKey)
        if (spec) {
          const fix = computeContrastAutoFix(spec, curStyles, {
            mode,
            contrastLevel: axes.contrastLevel,
          })
          if (fix) setModeToken(fgKey, fix.nextValue)
        }
      }
    }

    const p = currentPhysics()
    const sepCtx: SeparationContext = {
      mode,
      axes,
      physics: p,
      overrides: overrides as ThemeExpertOverrides,
      borderRaw: activeStyles().border,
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
      axes.framing !== "open" &&
      cardRgb !== null &&
      (axes.framing === "nested" && trayRgb
        ? !hasFigureGroundSeparation(trayRgb, canvasRgb, sepCtx) ||
          !hasFigureGroundSeparation(cardRgb, trayRgb, sepCtx)
        : !hasFigureGroundSeparation(cardRgb, canvasRgb, sepCtx))

    if (darkElevBroken) {
      setOv("darkElevation", "border-rim")
      if (currentPhysics().specularRim === "off") {
        setOv("specularRim", "subtle")
        delOv("specularIntensityPct")
      }
      setOv("borderStyle", "hairline-ring")
      setOv("borderWidth", "0px")
      delOv("borderOpacityPct")
    } else if (law1Broken) {
      setOv("borderStyle", "hairline-ring")
      setOv("borderWidth", "0px")
      delOv("borderOpacityPct")
    }

    if (darkElevBroken || law1Broken) {
      const updatedSepCtx: SeparationContext = {
        mode,
        axes,
        physics: currentPhysics(),
        overrides: overrides as ThemeExpertOverrides,
        borderRaw: activeStyles().border,
        cache,
      }
      if (cardRgb && !isBorderVisible(cardRgb, canvasRgb, updatedSepCtx)) {
        const borderFix = computeContrastAutoFix(
          BORDER_PAIR_SPEC,
          activeStyles(),
          {
            mode,
            contrastLevel: axes.contrastLevel,
            targetRatioOverride: 1.2,
          }
        )
        if (borderFix) setModeToken("border", borderFix.nextValue)
      }
    }
  }

  // === Phase 2: Trim Visual Weight Budget W into <= 4.0 (runs ONLY if W > 4.5) ===
  if (currentWeight().total > VISUAL_WEIGHT_BUDGET.OVERLOAD_NUDGE) {
    const done = () =>
      currentWeight().total <= VISUAL_WEIGHT_BUDGET.SWEET_SPOT_MAX

    // Step 1: Surface contour
    if (!done() && currentWeight().contour > 0) {
      setOv("surfaceContour", "flat")
      delOv("contourStrengthPct")
    }
    // Step 2: Crisp specular -> subtle
    if (
      !done() &&
      (currentPhysics().specularRim === "crisp" ||
        ((overrides.specularIntensityPct as number | undefined) ?? 0) > 45)
    ) {
      setOv("specularRim", "subtle")
      delOv("specularIntensityPct")
    }
    // Step 3: Liquid glass -> frosted
    if (
      !done() &&
      (currentPhysics().material === "liquid-glass" ||
        ((overrides.glassBlurPx as number | undefined) ?? 0) > 14)
    ) {
      setOv("material", "frosted")
      delOv("glassBlurPx")
    }
    // Step 4: Heavy bevel -> subtle
    if (
      !done() &&
      (currentPhysics().controlBevel === "press" ||
        currentPhysics().controlBevel === "machined" ||
        ((overrides.bevelDepthPct as number | undefined) ?? 0) > 50)
    ) {
      setOv("controlBevel", "subtle")
      delOv("bevelDepthPct")
    }
    // Step 5: Heavy elevation -> soft
    if (
      !done() &&
      (currentPhysics().elevation === "hard" ||
        currentPhysics().elevation === "diffused" ||
        currentPhysics().elevation === "stepped" ||
        ((overrides.elevationStrengthPct as number | undefined) ?? 0) > 120 ||
        ((overrides.elevationDepthPx as number | undefined) ?? 0) > 4)
    ) {
      setOv("elevation", "soft")
      delOv("elevationStrengthPct")
      delOv("elevationDepthPx")
    }
    // Step 6: Frosted material -> opaque
    if (!done() && currentWeight().material > 0) {
      setOv("material", "opaque")
      delOv("glassBlurPx")
    }
    // Step 7: Specular -> off (only if Law 1 stays satisfied without specular)
    if (!done() && currentWeight().specular > 0) {
      const trialOverrides = {
        ...overrides,
        specularRim: "off",
      } as ThemeExpertOverrides
      delete trialOverrides.specularIntensityPct
      const trialPhysics = resolveEffectivePhysics(axes, trialOverrides)
      const { canvasRgb, cardRgb } = resolveDerivedSurfaces(
        activeStyles(),
        mode,
        trialPhysics.material,
        cache
      )
      const trialSepCtx: SeparationContext = {
        mode,
        axes,
        physics: trialPhysics,
        overrides: trialOverrides,
        borderRaw: activeStyles().border,
        cache,
      }
      const safeToDropSpecular =
        axes.framing === "open" ||
        !cardRgb ||
        hasFigureGroundSeparation(cardRgb, canvasRgb, trialSepCtx)
      if (safeToDropSpecular) {
        setOv("specularRim", "off")
        delOv("specularIntensityPct")
      }
    }
    // Step 8: Subtle bevel -> none
    if (!done() && currentWeight().bevel > 0) {
      setOv("controlBevel", "none")
      delOv("bevelDepthPct")
    }
    // Step 9: Strong/2px border -> 1px solid
    if (
      !done() &&
      (currentWeight().border > 1.0 ||
        parseLength(currentPhysics().borderWidth, "px", 0) > 1 ||
        ((overrides.borderOpacityPct as number | undefined) ?? 0) > 40)
    ) {
      setOv("borderWidth", "1px")
      setOv("borderStyle", "solid")
      delOv("borderOpacityPct")
    }
  }

  if (!changed) return themeState

  return {
    ...themeState,
    styles: { light: lightStyles, dark: darkStyles },
    overrides: pruneExpertOverrides(overrides as ThemeExpertOverrides),
    familyOverrides: pruneFamilyOverrides(families as ThemeFamilyOverrides),
  }
}

/**
 * Compute the minimal atomic `HarmonizePatch` moving `themeState` to
 * `harmonizeTheme(themeState, mode)`, or `null` when already harmonized.
 */
export function computeHarmonizePatch(
  themeState: ThemeEditorState,
  mode: ThemeMode = themeState.currentMode
): HarmonizePatch | null {
  const next = harmonizeTheme(themeState, mode)
  if (next === themeState) return null

  const lightDiff: Record<string, string> = {}
  const darkDiff: Record<string, string> = {}
  for (const [key, value] of Object.entries(next.styles.light)) {
    if (value !== undefined && value !== themeState.styles.light[key]) {
      lightDiff[key] = value
    }
  }
  for (const [key, value] of Object.entries(next.styles.dark)) {
    if (value !== undefined && value !== themeState.styles.dark[key]) {
      darkDiff[key] = value
    }
  }

  const overrideUpdates: Record<string, unknown> = {}
  const clearOverrides: ThemeOverrideKey[] = []
  for (const key of Object.keys(themeState.overrides) as ThemeOverrideKey[]) {
    if (!Object.hasOwn(next.overrides, key)) clearOverrides.push(key)
  }
  for (const [key, value] of Object.entries(next.overrides) as [
    ThemeOverrideKey,
    unknown,
  ][]) {
    if (themeState.overrides[key] !== value) overrideUpdates[key] = value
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
      continue
    }
    if (nextFam) {
      const diff: Record<string, unknown> = {}
      let famChanged = false
      for (const key of Object.keys(prevFam ?? {})) {
        if (!Object.hasOwn(nextFam, key)) {
          diff[key] = undefined
          famChanged = true
        }
      }
      for (const [key, value] of Object.entries(nextFam)) {
        if (prevFam?.[key] !== value) {
          diff[key] = value
          famChanged = true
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
  const hasOverrides = Object.keys(overrideUpdates).length > 0

  return {
    ...(hasLight || hasDark
      ? {
          styles: {
            ...(hasLight ? { light: lightDiff } : {}),
            ...(hasDark ? { dark: darkDiff } : {}),
          },
        }
      : {}),
    ...(hasOverrides
      ? { overrides: overrideUpdates as HarmonizePatch["overrides"] }
      : {}),
    ...(clearOverrides.length > 0 ? { clearOverrides } : {}),
    ...(hasFamilyDiff
      ? { familyOverrides: familyPatch as HarmonizePatch["familyOverrides"] }
      : {}),
  }
}

/**
 * Compute an atomic `HarmonizePatch` for 1-click Auto-Fix of a single contrast
 * pair in `mode` (ready for `EditorStore.applyHarmonizePatch`).
 */
export function computeSingleContrastFixPatch(
  pair: ContrastPairSpec,
  themeState: ThemeEditorState,
  mode: ThemeMode = themeState.currentMode
): HarmonizePatch | null {
  const physics = resolveEffectivePhysics(themeState.axes, themeState.overrides)
  const fix = computeContrastAutoFix(pair, themeState.styles[mode], {
    mode,
    contrastLevel: themeState.axes.contrastLevel,
    fieldFill: themeState.axes.fieldFill,
    material: physics.material,
  })
  if (!fix || fix.nextValue === fix.previousValue) return null
  return {
    styles: {
      [mode]: { [fix.token]: fix.nextValue },
    },
  }
}

/**
 * Compute an atomic `HarmonizePatch` fixing all failing required (or advisory)
 * contrast pairs for `mode` in one single undo entry.
 */
export function computeContrastFixAllPatch(
  themeState: ThemeEditorState,
  mode: ThemeMode = themeState.currentMode,
  options?: { readonly includeAdvisory?: boolean }
): HarmonizePatch | null {
  const report = evaluateGuardrails(themeState, mode)
  const physics = resolveEffectivePhysics(themeState.axes, themeState.overrides)
  const { modeStyles } = computeAllContrastFixes(
    report.contrastResults as readonly ContrastResult[],
    themeState.styles[mode],
    {
      mode,
      contrastLevel: themeState.axes.contrastLevel,
      fieldFill: themeState.axes.fieldFill,
      material: physics.material,
      includeAdvisory: options?.includeAdvisory,
    }
  )
  if (Object.keys(modeStyles).length === 0) return null
  return {
    styles: {
      [mode]: modeStyles,
    },
  }
}
