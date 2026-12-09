// WeakMap-memoized Guardrails evaluation engine combining normative WCAG 2.2 /
// SC 1.4.11 + advisory APCA contrast auditing with all 4 Physical Laws and
// Visual Weight Budget (`W`).

import { VISUAL_WEIGHT_BUDGET } from "../config/constants"
import type {
  GuardrailsReport,
  GuardrailsStatus,
  PhysicsFinding,
  ThemeMode,
  ThemeState,
  VisualWeightBreakdown,
} from "../types"
import {
  checkThemeContrast,
  createColorParseCache,
  parseColorCached,
  resolveDerivedSurfaces,
  resolveToCompositedSrgb,
  srgbToOklch,
  type ColorParseCache,
} from "./contrast-checker"
import {
  computeInnerRadiusPx,
  computeOuterRadiusPx,
  deriveSurfaceProperties,
  resolveEffectivePhysics,
} from "./derive-surface"
import { formatCssNumber, parseLength } from "./length"
import { resolveModeShadowInputs } from "./shadows"
import {
  CHROMATIC_DARK_TOKENS,
  YELLOW_INK_PAIRS,
  angularDistanceDeg,
  cMaxInSrgb,
  computeVisualWeight,
  deltaLMin,
  displayedModeColors,
  findFalseSignifierFamilies,
  hasFigureGroundSeparation,
  hasGlassOnGlassOverride,
  hasSunkenFamilyOverride,
  hasSunkenPortalOverride,
  hasTranslucentMaterial,
  isBorderVisible,
  isHardElevationActive,
  isObliqueLight,
  resolveLightAngleDeg,
  shadowVectorAngleDeg,
  violatesYellowInkRule,
  type GuardrailsEvaluationOptions,
  type SeparationContext,
} from "./guardrails-physics"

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
              autoFixable: false,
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
      autoFixable: false,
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
  let fixableContrastFailures = 0

  for (const result of contrastResults) {
    if (result.unresolved) {
      advisoryCount++
      continue
    }
    if (result.tier === "required" && !result.passes) {
      fixableContrastFailures++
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

  const blockingCount = textFailCount + nonTextFailCount
  const status: GuardrailsStatus =
    blockingCount > 0
      ? "error"
      : physicsErrorCount > 0 ||
          advisoryCount > 0 ||
          visualWeight.total > VISUAL_WEIGHT_BUDGET.OVERLOAD_NUDGE
        ? "warn"
        : "ok"

  const canHarmonize =
    physicsErrorCount > 0 ||
    visualWeight.total > VISUAL_WEIGHT_BUDGET.OVERLOAD_NUDGE
  const canFixContrast = fixableContrastFailures > 0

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
