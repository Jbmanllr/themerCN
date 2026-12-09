// Deterministic 2-phase idempotent 1-click Harmonize and single/bulk contrast
// auto-fix patch builders for Live Guardrails.

import * as culori from "culori"
import { VISUAL_WEIGHT_BUDGET } from "../config/constants"
import {
  pruneFamilyOverrides,
  pruneFinishDomain,
  pruneFramingDomain,
} from "../config/theme-normalization"
import type {
  ComponentFamilyId,
  ContrastPairSpec,
  ContrastResult,
  CustomShadowScale,
  GuardrailsHarmonizePreview,
  HarmonizeDiffItem,
  HarmonizePatch,
  ModeScopedValue,
  ThemeColorTokens,
  ThemeFamilyOverrides,
  ThemeFinishDomain,
  ThemeFramingDomain,
  ThemeMode,
  ThemeState,
} from "../types"
import {
  CONTRAST_PAIR_CATALOG,
  computeAllContrastFixes,
  computeContrastAutoFix,
  createColorParseCache,
  resolveDerivedSurfaces,
  resolveToCompositedSrgb,
  srgbToOklch,
} from "./contrast-checker"
import {
  computeOuterRadiusPx,
  resolveEffectivePhysics,
  resolveFinishDefaults,
} from "./derive-surface"
import {
  SIDEBAR_SYNC_MAP,
  isSidebarColorKey,
  resolveEffectiveColor,
} from "./effective-color"
import { evaluateGuardrails } from "./guardrails-eval"
import {
  PASSIVE_CONTAINER_FAMILIES,
  YELLOW_INK_PAIRS,
  angularDistanceDeg,
  computeVisualWeight,
  displayedModeColors,
  hasFigureGroundSeparation,
  hasGlassOnGlassOverride,
  hasInsetShadow,
  hasSunkenFamilyOverride,
  hasTranslucentMaterial,
  isBorderVisible,
  isHardElevationActive,
  isObliqueLight,
  isTranslucentColorValue,
  resolveLightAngleDeg,
  shadowVectorAngleDeg,
  violatesYellowInkRule,
  type SeparationContext,
} from "./guardrails-physics"
import { formatCssNumber, parseLength } from "./length"
import { resolveModeShadowInputs } from "./shadows"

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

function clearInvalidModeScoped(
  bag: Record<string, unknown>,
  key: string,
  mode: ThemeMode,
  isInvalid: (value: string | undefined) => boolean
): boolean {
  const raw = bag[key] as ModeScopedValue | undefined
  if (raw === undefined) return false
  if (typeof raw === "string") {
    if (!isInvalid(raw)) return false
    delete bag[key]
    return true
  }
  const otherMode: ThemeMode = mode === "dark" ? "light" : "dark"
  let mutated = false
  const next: { light?: string; dark?: string } = { ...raw }
  if (next[mode] !== undefined && isInvalid(next[mode])) {
    delete next[mode]
    mutated = true
  }
  if (next[otherMode] !== undefined && isInvalid(next[otherMode])) {
    delete next[otherMode]
    mutated = true
  }
  if (!mutated) return false
  if (next.light === undefined && next.dark === undefined) {
    delete bag[key]
  } else {
    bag[key] = next
  }
  return true
}

function customShadowsEqual(
  a: CustomShadowScale | undefined,
  b: CustomShadowScale | undefined
): boolean {
  if (a === b) return true
  if (!a || !b) return false
  return (
    a.blur === b.blur &&
    a.spread === b.spread &&
    a.offsetX === b.offsetX &&
    a.offsetY === b.offsetY &&
    a.light.color === b.light.color &&
    a.light.opacity === b.light.opacity &&
    a.light.blur === b.light.blur &&
    a.light.spread === b.light.spread &&
    a.light.offsetX === b.light.offsetX &&
    a.light.offsetY === b.light.offsetY &&
    a.dark.color === b.dark.color &&
    a.dark.opacity === b.dark.opacity &&
    a.dark.blur === b.dark.blur &&
    a.dark.spread === b.dark.spread &&
    a.dark.offsetX === b.dark.offsetX &&
    a.dark.offsetY === b.dark.offsetY
  )
}

function modeScopedValuesEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (
    typeof a === "object" &&
    a !== null &&
    typeof b === "object" &&
    b !== null
  ) {
    const ao = a as Record<string, unknown>
    const bo = b as Record<string, unknown>
    const keys = new Set([...Object.keys(ao), ...Object.keys(bo)])
    for (const k of keys) {
      if (ao[k] !== bo[k]) return false
    }
    return true
  }
  return false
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
  let regionPolarity = themeState.color.regionPolarity
  let lightColors: ThemeColorTokens = { ...themeState.color.light }
  let darkColors: ThemeColorTokens = { ...themeState.color.dark }
  let changed = false

  const workingState = (): ThemeState => ({
    ...themeState,
    color: {
      ...themeState.color,
      regionPolarity,
      light: lightColors,
      dark: darkColors,
    },
    framing,
    finish,
  })
  const displayedColors = () => displayedModeColors(workingState(), mode)
  const currentPhysics = () => resolveEffectivePhysics(workingState())
  const currentWeight = () => computeVisualWeight(workingState())

  const setModeColor = (token: string, value: string) => {
    if (regionPolarity === "synced-sidebar" && isSidebarColorKey(token)) {
      const nextLight: ThemeColorTokens = { ...lightColors }
      const nextDark: ThemeColorTokens = { ...darkColors }
      for (const [sidebarKey, canvasKey] of Object.entries(SIDEBAR_SYNC_MAP)) {
        nextLight[sidebarKey] = lightColors[canvasKey]
        nextDark[sidebarKey] = darkColors[canvasKey]
      }
      lightColors = nextLight
      darkColors = nextDark
      regionPolarity = "matched"
      changed = true
    }
    const resolved = resolveEffectiveColor(workingState(), mode, token)
    if (resolved.ownerMode === "dark") {
      if (darkColors[resolved.ownerToken] !== value) {
        darkColors = { ...darkColors, [resolved.ownerToken]: value }
        changed = true
      }
    } else if (lightColors[resolved.ownerToken] !== value) {
      lightColors = { ...lightColors, [resolved.ownerToken]: value }
      changed = true
    }
  }

  const otherMode: ThemeMode = mode === "dark" ? "light" : "dark"

  const setShadowOffset = (
    axis: "offsetX" | "offsetY",
    value: string,
    otherModeAlsoInvalid = false
  ) => {
    if (!finish.shadows) return
    const nextShadows: CustomShadowScale = finish.shadows
    const currentEffective = nextShadows[mode][axis] ?? nextShadows[axis]
    if (currentEffective === value) return
    if (otherModeAlsoInvalid) {
      if (
        nextShadows[axis] !== value ||
        nextShadows[mode][axis] !== undefined
      ) {
        nextShadows[axis] = value
        delete nextShadows[mode][axis]
        if (nextShadows[otherMode][axis] === value) {
          delete nextShadows[otherMode][axis]
        }
        changed = true
      }
    } else if (nextShadows[axis] === value) {
      if (nextShadows[mode][axis] !== undefined) {
        delete nextShadows[mode][axis]
        changed = true
      }
    } else {
      nextShadows[mode][axis] = value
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
    if (
      clearInvalidModeScoped(families.overlays, "shadow", mode, hasInsetShadow)
    ) {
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
    if (
      clearInvalidModeScoped(families.cards, "bg", mode, (val) =>
        isTranslucentColorValue(val, cache)
      )
    ) {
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
            const otherInputs = resolveModeShadowInputs(
              finish.shadows,
              otherMode
            )
            const otherOblique = parseLength(otherInputs.offsetX, "px", 0) !== 0
            setShadowOffset("offsetX", "0px", otherOblique)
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
        clearInvalidModeScoped(families.cards, "shadow", mode, hasInsetShadow)
      ) {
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
        const otherInputs = resolveModeShadowInputs(finish.shadows, otherMode)
        const otherDx = parseLength(otherInputs.offsetX, "px", 0)
        const otherDy = parseLength(otherInputs.offsetY, "px", 0)
        const otherR = Math.hypot(otherDx, otherDy)
        const otherAlsoInvalid =
          otherR >= 1 &&
          (otherDy < -0.5 ||
            ((p.controlBevel !== "none" || p.specularRim !== "off") &&
              angularDistanceDeg(
                shadowVectorAngleDeg(otherDx, otherDy),
                angle
              ) > 25))
        const rad = ((180 - angle) * Math.PI) / 180
        const mag = Math.max(1, r)
        setShadowOffset(
          "offsetX",
          formatPxValue(mag * Math.sin(rad)),
          otherAlsoInvalid
        )
        setShadowOffset(
          "offsetY",
          formatPxValue(mag * Math.cos(rad)),
          otherAlsoInvalid
        )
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
    const curColors = displayedColors()
    const { canvasRgb, cardRgb, trayRgb } = resolveDerivedSurfaces(
      curColors,
      mode,
      currentPhysics().material,
      cache
    )
    const lBg = srgbToOklch(canvasRgb).l
    const lCard = cardRgb ? srgbToOklch(cardRgb).l : lBg

    for (const [bgKey, fgKey] of YELLOW_INK_PAIRS) {
      const liveColors = displayedColors()
      const rawBg = liveColors[bgKey]
      const rawFg = liveColors[fgKey]
      if (!rawBg || !rawFg) continue
      const bgRgb = resolveToCompositedSrgb(rawBg, canvasRgb, cache).rgb
      const fgRgb = resolveToCompositedSrgb(rawFg, bgRgb, cache).rgb
      if (violatesYellowInkRule(bgRgb, fgRgb, themeState.color.contrastLevel)) {
        const spec = YELLOW_PAIR_SPECS.get(fgKey)
        if (spec) {
          const fix = computeContrastAutoFix(spec, liveColors, {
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
      borderRaw: displayedColors().border,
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
        borderRaw: displayedColors().border,
        cache,
      }
      const nestedCardTrayNeedsBorder =
        framing.envelope === "nested" &&
        trayRgb !== null &&
        cardRgb !== null &&
        !hasFigureGroundSeparation(cardRgb, trayRgb, updatedSepCtx)
      const nestedTrayCanvasNeedsBorder =
        framing.envelope === "nested" &&
        trayRgb !== null &&
        !hasFigureGroundSeparation(trayRgb, canvasRgb, updatedSepCtx)
      const flatNeedsBorder =
        framing.envelope !== "nested" &&
        cardRgb !== null &&
        !isBorderVisible(cardRgb, canvasRgb, updatedSepCtx)

      if (nestedCardTrayNeedsBorder && trayRgb) {
        const trayHex = culori.formatHex({
          mode: "rgb",
          r: trayRgb.r,
          g: trayRgb.g,
          b: trayRgb.b,
        })
        const borderFix = computeContrastAutoFix(
          BORDER_PAIR_SPEC,
          { ...displayedColors(), background: trayHex },
          {
            mode,
            contrastLevel: themeState.color.contrastLevel,
            targetRatioOverride: 1.25,
          }
        )
        if (borderFix) setModeColor("border", borderFix.nextValue)
      } else if (nestedTrayCanvasNeedsBorder || flatNeedsBorder) {
        const borderFix = computeContrastAutoFix(
          BORDER_PAIR_SPEC,
          displayedColors(),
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
        displayedColors(),
        mode,
        trialPhysics.material,
        cache
      )
      const trialSepCtx: SeparationContext = {
        mode,
        contrastLevel: themeState.color.contrastLevel,
        physics: trialPhysics,
        finish: trialFinish,
        borderRaw: displayedColors().border,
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
      regionPolarity,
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
  const regionPolarityChanged =
    next.color.regionPolarity !== themeState.color.regionPolarity
  if (regionPolarityChanged) {
    diffs.push({
      label: "Region polarity",
      before: themeState.color.regionPolarity,
      after: next.color.regionPolarity,
    })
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
    const equal =
      key === "shadows"
        ? customShadowsEqual(
            prevVal as CustomShadowScale | undefined,
            nextVal as CustomShadowScale | undefined
          )
        : prevVal === nextVal
    if (!equal) {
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
        if (!modeScopedValuesEqual(prevFam?.[key], value)) {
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
    ...(hasLight || hasDark || regionPolarityChanged
      ? {
          color: {
            ...(regionPolarityChanged
              ? { regionPolarity: next.color.regionPolarity }
              : {}),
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

function routeContrastFixesToPatch(
  themeState: ThemeState,
  mode: ThemeMode,
  tokenUpdates: Readonly<Record<string, string>>
): HarmonizePatch | null {
  const entries = Object.entries(tokenUpdates)
  if (entries.length === 0) return null

  const lightPatch: Record<string, string> = {}
  const darkPatch: Record<string, string> = {}
  let nextRegionPolarity: ThemeState["color"]["regionPolarity"] | undefined

  if (
    themeState.color.regionPolarity === "synced-sidebar" &&
    entries.some(([token]) => isSidebarColorKey(token))
  ) {
    nextRegionPolarity = "matched"
    for (const [sidebarKey, canvasKey] of Object.entries(SIDEBAR_SYNC_MAP)) {
      const lightCanvas = themeState.color.light[canvasKey]
      if (lightCanvas !== undefined) lightPatch[sidebarKey] = lightCanvas
      const darkCanvas = themeState.color.dark[canvasKey]
      if (darkCanvas !== undefined) darkPatch[sidebarKey] = darkCanvas
    }
    for (const [token, value] of entries) {
      if (mode === "dark") darkPatch[token] = value
      else lightPatch[token] = value
    }
  } else {
    for (const [token, value] of entries) {
      const resolved = resolveEffectiveColor(themeState, mode, token)
      if (resolved.ownerMode === "dark") {
        darkPatch[resolved.ownerToken] = value
      } else {
        lightPatch[resolved.ownerToken] = value
      }
    }
  }

  const hasLight = Object.keys(lightPatch).length > 0
  const hasDark = Object.keys(darkPatch).length > 0
  if (!hasLight && !hasDark && nextRegionPolarity === undefined) return null

  return {
    color: {
      ...(nextRegionPolarity !== undefined
        ? { regionPolarity: nextRegionPolarity }
        : {}),
      ...(hasLight ? { light: lightPatch } : {}),
      ...(hasDark ? { dark: darkPatch } : {}),
    },
  }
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
  return routeContrastFixesToPatch(themeState, mode, {
    [fix.token]: fix.nextValue,
  })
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
  return routeContrastFixesToPatch(themeState, mode, modeStyles)
}
