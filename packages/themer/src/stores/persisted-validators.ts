// Structural runtime validators for persisted v2 5-domain editor state.
//
// Contract:
// - Pure `stores` helper module (ADR 0003); validates untrusted JSON parsed
//   from `localStorage` before trusting its shape (CODING_STANDARDS §1).
// - Preserves sparse/unset built-in colour keys (`ARCHITECTURE.md`: "A built-in
//   style left out is not a wrong shape"), while rejecting prototype-polluting
//   and CSS-breaking token names.
// - Rejects empty `appliedMix: {}`, empty `ModeScopedValue: {}`, and unknown
//   keys on every domain, checkpoint, `HSLAdjustments`, `ThemeState`, and
//   `PresetBaseline` record.

import { isOneOf, isRecord, isString } from "../config/settings"
import type {
  ColorTransformCheckpoint,
  ContinuousOverrideKey,
  CustomShadowModeSpec,
  CustomShadowScale,
  HSLAdjustments,
  PresetBaseline,
  ThemeColorDomain,
  ThemeColorTokens,
  ThemeComponentOverrides,
  ThemeDomain,
  ThemeFamilyOverrides,
  ThemeFinishDomain,
  ThemeFontSlots,
  ThemeFramingDomain,
  ThemeInteractionDomain,
  ThemeState,
  ThemeTypographyDomain,
} from "../types"
import {
  ACCENT_CHROMAS,
  APP_SHELL_MODES,
  BORDER_STYLES,
  CONTAINER_FRAMINGS,
  CONTINUOUS_OVERRIDE_BOUNDS,
  CONTRAST_LEVELS,
  CONTROL_BEVELS,
  CONTROL_SHAPES,
  CORNER_SHAPES,
  DARK_ELEVATIONS,
  DENSITIES,
  ELEVATIONS,
  FIELD_FILLS,
  FINISHES,
  FOCUS_RINGS,
  FRAME_CAPS,
  FRAME_ENVELOPES,
  HEADING_WEIGHTS,
  ICON_STROKES,
  LIGHT_ANGLES,
  MATERIALS,
  MOTIONS,
  NEUTRAL_TINTS,
  OPTICAL_TRACKINGS,
  PAGE_SECTION_STYLES,
  RADIUS_MODES,
  REGION_POLARITIES,
  SHADOW_TINTS,
  SPECULAR_RIMS,
  STATE_RESPONSES,
  SURFACE_CONTOURS,
  THEME_DOMAINS,
  TYPE_SCALES,
  TYPOGRAPHY_PAIRINGS,
  isValidFrameComposition,
} from "../types/design-axes"
import {
  COMPONENT_FAMILY_IDS,
  COMPONENT_OVERRIDE_IDS,
  COMPONENT_OVERRIDE_REGISTRY,
  FAMILY_OVERRIDE_SCHEMA,
  type ComponentOverrideTokenDescriptor,
  type FamilyOverrideDescriptor,
} from "../types/slot-registry"
import { FONT_SLOT_KEYS } from "../types/theme"
import { convertLength } from "../utils/length"
import type { PersistedEditorState } from "./persisted-state"

const SAFE_COLOR_TOKEN_KEY_RE = /^[a-zA-Z0-9-]+$/

const isNeutralTint = isOneOf(NEUTRAL_TINTS)
const isContrastLevel = isOneOf(CONTRAST_LEVELS)
const isAccentChroma = isOneOf(ACCENT_CHROMAS)
const isRegionPolarity = isOneOf(REGION_POLARITIES)
const isAppShellMode = isOneOf(APP_SHELL_MODES)
const isPageSectionStyle = isOneOf(PAGE_SECTION_STYLES)
const isFrameEnvelope = isOneOf(FRAME_ENVELOPES)
const isFrameCap = isOneOf(FRAME_CAPS)
const isContainerFraming = isOneOf(CONTAINER_FRAMINGS)
const isControlShape = isOneOf(CONTROL_SHAPES)
const isCornerShape = isOneOf(CORNER_SHAPES)
const isDensity = isOneOf(DENSITIES)
const isRadiusMode = isOneOf(RADIUS_MODES)
const isFinish = isOneOf(FINISHES)
const isFieldFill = isOneOf(FIELD_FILLS)
const isMaterial = isOneOf(MATERIALS)
const isElevation = isOneOf(ELEVATIONS)
const isDarkElevation = isOneOf(DARK_ELEVATIONS)
const isSurfaceContour = isOneOf(SURFACE_CONTOURS)
const isControlBevel = isOneOf(CONTROL_BEVELS)
const isSpecularRim = isOneOf(SPECULAR_RIMS)
const isLightAngle = isOneOf(LIGHT_ANGLES)
const isShadowTint = isOneOf(SHADOW_TINTS)
const isBorderStyle = isOneOf(BORDER_STYLES)
const isTypographyPairing = isOneOf(TYPOGRAPHY_PAIRINGS)
const isOpticalTracking = isOneOf(OPTICAL_TRACKINGS)
const isTypeScale = isOneOf(TYPE_SCALES)
const isHeadingWeight = isOneOf(HEADING_WEIGHTS)
const isIconStroke = isOneOf(ICON_STROKES)
const isMotion = isOneOf(MOTIONS)
const isStateResponse = isOneOf(STATE_RESPONSES)
const isFocusRing = isOneOf(FOCUS_RINGS)
const isThemeDomain = isOneOf(THEME_DOMAINS)
const isComponentFamilyId = isOneOf(COMPONENT_FAMILY_IDS)
const isComponentOverrideId = isOneOf(COMPONENT_OVERRIDE_IDS)

function hasOnlyAllowedKeys(
  record: Record<string, unknown>,
  allowed: ReadonlySet<string>
): boolean {
  for (const key of Object.keys(record)) {
    if (!allowed.has(key)) return false
  }
  return true
}

function isColorTokens(value: unknown): value is ThemeColorTokens {
  if (!isRecord(value)) return false
  for (const [key, entry] of Object.entries(value)) {
    if (
      key in Object.prototype ||
      !SAFE_COLOR_TOKEN_KEY_RE.test(key) ||
      !isString(entry)
    ) {
      return false
    }
  }
  return true
}

const HSL_ADJUSTMENTS_KEYS: ReadonlySet<string> = new Set([
  "hueShift",
  "saturationScale",
  "lightnessScale",
])

function isHslAdjustments(value: unknown): value is HSLAdjustments {
  return (
    isRecord(value) &&
    hasOnlyAllowedKeys(value, HSL_ADJUSTMENTS_KEYS) &&
    Number.isFinite(value.hueShift) &&
    Number.isFinite(value.saturationScale) &&
    Number.isFinite(value.lightnessScale)
  )
}

function isNonNegativeCssLength(value: unknown): value is string {
  if (!isString(value)) return false
  const px = convertLength(value, "px")
  return px !== null && px >= 0
}

function isBoundedNumber(key: ContinuousOverrideKey, value: unknown): boolean {
  const [min, max] = CONTINUOUS_OVERRIDE_BOUNDS[key]
  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    value >= min &&
    value <= max
  )
}

const COLOR_CHECKPOINT_KEYS: ReadonlySet<string> = new Set([
  "light",
  "dark",
  "baseNeutralTint",
  "baseContrastLevel",
  "baseAccentChroma",
])

function isColorTransformCheckpoint(
  value: unknown
): value is ColorTransformCheckpoint {
  return (
    isRecord(value) &&
    hasOnlyAllowedKeys(value, COLOR_CHECKPOINT_KEYS) &&
    isColorTokens(value.light) &&
    isColorTokens(value.dark) &&
    isNeutralTint(value.baseNeutralTint) &&
    isContrastLevel(value.baseContrastLevel) &&
    isAccentChroma(value.baseAccentChroma)
  )
}

const COLOR_DOMAIN_KEYS: ReadonlySet<string> = new Set([
  "paletteId",
  "light",
  "dark",
  "neutralTint",
  "contrastLevel",
  "accentChroma",
  "regionPolarity",
  "hslAdjustments",
  "checkpoint",
])

function isThemeColorDomain(
  value: unknown,
  allowCheckpoint: boolean
): value is ThemeColorDomain {
  if (!isRecord(value) || !hasOnlyAllowedKeys(value, COLOR_DOMAIN_KEYS)) {
    return false
  }
  if (!allowCheckpoint && value.checkpoint !== undefined) return false
  return (
    (value.paletteId === null || isString(value.paletteId)) &&
    isColorTokens(value.light) &&
    isColorTokens(value.dark) &&
    isNeutralTint(value.neutralTint) &&
    isContrastLevel(value.contrastLevel) &&
    isAccentChroma(value.accentChroma) &&
    isRegionPolarity(value.regionPolarity) &&
    isHslAdjustments(value.hslAdjustments) &&
    (value.checkpoint === undefined ||
      isColorTransformCheckpoint(value.checkpoint))
  )
}

const isFontSlotKey = isOneOf(FONT_SLOT_KEYS)

function isFontSlots(value: unknown): value is ThemeFontSlots {
  if (!isRecord(value)) return false
  for (const key of Object.keys(value)) {
    if (!isFontSlotKey(key)) return false
  }
  return FONT_SLOT_KEYS.every((slot) => isString(value[slot]))
}

function isPartialFontSlots(value: unknown): value is Partial<ThemeFontSlots> {
  if (!isRecord(value)) return false
  for (const [key, entry] of Object.entries(value)) {
    if (!isFontSlotKey(key)) return false
    if (entry !== undefined && !isString(entry)) return false
  }
  return true
}

const TYPOGRAPHY_DOMAIN_KEYS: ReadonlySet<string> = new Set([
  "pairing",
  "fonts",
  "darkFonts",
  "opticalTracking",
  "letterSpacing",
  "typeScale",
  "headingWeight",
  "iconStroke",
])

function isThemeTypographyDomain(
  value: unknown
): value is ThemeTypographyDomain {
  if (!isRecord(value) || !hasOnlyAllowedKeys(value, TYPOGRAPHY_DOMAIN_KEYS)) {
    return false
  }
  return (
    isTypographyPairing(value.pairing) &&
    isFontSlots(value.fonts) &&
    (value.darkFonts === undefined || isPartialFontSlots(value.darkFonts)) &&
    isOpticalTracking(value.opticalTracking) &&
    isString(value.letterSpacing) &&
    (value.typeScale === undefined || isTypeScale(value.typeScale)) &&
    (value.headingWeight === undefined ||
      isHeadingWeight(value.headingWeight)) &&
    (value.iconStroke === undefined || isIconStroke(value.iconStroke))
  )
}

const FRAMING_DOMAIN_KEYS: ReadonlySet<string> = new Set([
  "shell",
  "page",
  "envelope",
  "header",
  "footer",
  "controlShape",
  "cornerShape",
  "radius",
  "spacing",
  "density",
  "radiusMode",
  "framePad",
  "radiusOuterPx",
  "radiusInnerPx",
  "segmentedGapPx",
])

function isThemeFramingDomain(value: unknown): value is ThemeFramingDomain {
  if (!isRecord(value) || !hasOnlyAllowedKeys(value, FRAMING_DOMAIN_KEYS)) {
    return false
  }
  if (
    !isAppShellMode(value.shell) ||
    !isPageSectionStyle(value.page) ||
    !isFrameEnvelope(value.envelope) ||
    !isFrameCap(value.header) ||
    !isFrameCap(value.footer) ||
    !isValidFrameComposition(value.envelope, value.header, value.footer)
  ) {
    return false
  }
  return (
    isControlShape(value.controlShape) &&
    (value.cornerShape === undefined || isCornerShape(value.cornerShape)) &&
    isString(value.radius) &&
    isString(value.spacing) &&
    isDensity(value.density) &&
    isRadiusMode(value.radiusMode) &&
    (value.framePad === undefined || isNonNegativeCssLength(value.framePad)) &&
    (value.radiusOuterPx === undefined ||
      isBoundedNumber("radiusOuterPx", value.radiusOuterPx)) &&
    (value.radiusInnerPx === undefined ||
      isBoundedNumber("radiusInnerPx", value.radiusInnerPx)) &&
    (value.segmentedGapPx === undefined ||
      isBoundedNumber("segmentedGapPx", value.segmentedGapPx))
  )
}

const SHADOW_MODE_KEYS: ReadonlySet<string> = new Set([
  "color",
  "opacity",
  "blur",
  "spread",
  "offsetX",
  "offsetY",
])

function isShadowModeSpec(value: unknown): value is CustomShadowModeSpec {
  if (!isRecord(value) || !hasOnlyAllowedKeys(value, SHADOW_MODE_KEYS)) {
    return false
  }
  return (
    isString(value.color) &&
    isString(value.opacity) &&
    (value.blur === undefined || isString(value.blur)) &&
    (value.spread === undefined || isString(value.spread)) &&
    (value.offsetX === undefined || isString(value.offsetX)) &&
    (value.offsetY === undefined || isString(value.offsetY))
  )
}

const SHADOW_SCALE_KEYS_SET: ReadonlySet<string> = new Set([
  "blur",
  "spread",
  "offsetX",
  "offsetY",
  "light",
  "dark",
])

function isCustomShadowScale(value: unknown): value is CustomShadowScale {
  if (!isRecord(value) || !hasOnlyAllowedKeys(value, SHADOW_SCALE_KEYS_SET)) {
    return false
  }
  return (
    isString(value.blur) &&
    isString(value.spread) &&
    isString(value.offsetX) &&
    isString(value.offsetY) &&
    isShadowModeSpec(value.light) &&
    isShadowModeSpec(value.dark)
  )
}

const FINISH_DOMAIN_KEYS: ReadonlySet<string> = new Set([
  "profile",
  "fieldFill",
  "shadows",
  "material",
  "elevation",
  "darkElevation",
  "surfaceContour",
  "controlBevel",
  "specularRim",
  "lightAngle",
  "shadowTint",
  "borderWidth",
  "borderStyle",
  "borderOpacityPct",
  "elevationStrengthPct",
  "elevationDepthPx",
  "contourStrengthPct",
  "bevelDepthPct",
  "specularIntensityPct",
  "glassBlurPx",
  "lightAngleDeg",
])

function isThemeFinishDomain(value: unknown): value is ThemeFinishDomain {
  if (!isRecord(value) || !hasOnlyAllowedKeys(value, FINISH_DOMAIN_KEYS)) {
    return false
  }
  return (
    isFinish(value.profile) &&
    isFieldFill(value.fieldFill) &&
    (value.shadows === undefined || isCustomShadowScale(value.shadows)) &&
    (value.material === undefined || isMaterial(value.material)) &&
    (value.elevation === undefined || isElevation(value.elevation)) &&
    (value.darkElevation === undefined ||
      isDarkElevation(value.darkElevation)) &&
    (value.surfaceContour === undefined ||
      isSurfaceContour(value.surfaceContour)) &&
    (value.controlBevel === undefined || isControlBevel(value.controlBevel)) &&
    (value.specularRim === undefined || isSpecularRim(value.specularRim)) &&
    (value.lightAngle === undefined || isLightAngle(value.lightAngle)) &&
    (value.shadowTint === undefined || isShadowTint(value.shadowTint)) &&
    (value.borderWidth === undefined ||
      isNonNegativeCssLength(value.borderWidth)) &&
    (value.borderStyle === undefined || isBorderStyle(value.borderStyle)) &&
    (value.borderOpacityPct === undefined ||
      isBoundedNumber("borderOpacityPct", value.borderOpacityPct)) &&
    (value.elevationStrengthPct === undefined ||
      isBoundedNumber("elevationStrengthPct", value.elevationStrengthPct)) &&
    (value.elevationDepthPx === undefined ||
      isBoundedNumber("elevationDepthPx", value.elevationDepthPx)) &&
    (value.contourStrengthPct === undefined ||
      isBoundedNumber("contourStrengthPct", value.contourStrengthPct)) &&
    (value.bevelDepthPct === undefined ||
      isBoundedNumber("bevelDepthPct", value.bevelDepthPct)) &&
    (value.specularIntensityPct === undefined ||
      isBoundedNumber("specularIntensityPct", value.specularIntensityPct)) &&
    (value.glassBlurPx === undefined ||
      isBoundedNumber("glassBlurPx", value.glassBlurPx)) &&
    (value.lightAngleDeg === undefined ||
      isBoundedNumber("lightAngleDeg", value.lightAngleDeg))
  )
}

const INTERACTION_DOMAIN_KEYS: ReadonlySet<string> = new Set([
  "motion",
  "stateResponse",
  "focusRing",
])

function isThemeInteractionDomain(
  value: unknown
): value is ThemeInteractionDomain {
  if (!isRecord(value) || !hasOnlyAllowedKeys(value, INTERACTION_DOMAIN_KEYS)) {
    return false
  }
  return (
    isMotion(value.motion) &&
    (value.stateResponse === undefined ||
      isStateResponse(value.stateResponse)) &&
    (value.focusRing === undefined || isFocusRing(value.focusRing))
  )
}

type FamilyTokenPrefix = Extract<
  FamilyOverrideDescriptor,
  { kind: "attr" }
>["familyTokenPrefix"]

const FAMILY_ATTR_VALIDATORS: Readonly<
  Record<FamilyTokenPrefix, (value: unknown) => boolean>
> = {
  "cards-framing": isContainerFraming,
  "buttons-bevel": isControlBevel,
  "overlays-material": isMaterial,
}

function isModeScopedValue(value: unknown): boolean {
  if (isString(value)) return true
  if (!isRecord(value)) return false
  let definedCount = 0
  for (const [key, entry] of Object.entries(value)) {
    if (key !== "light" && key !== "dark") return false
    if (entry === undefined) continue
    if (!isString(entry)) return false
    definedCount += 1
  }
  return definedCount > 0
}

function isThemeFamilyOverrides(value: unknown): value is ThemeFamilyOverrides {
  if (!isRecord(value)) return false
  for (const [family, overrides] of Object.entries(value)) {
    if (overrides === undefined) continue
    if (!isComponentFamilyId(family) || !isRecord(overrides)) return false
    const schema = FAMILY_OVERRIDE_SCHEMA[family] as Record<
      string,
      FamilyOverrideDescriptor | undefined
    >
    for (const [key, raw] of Object.entries(overrides)) {
      if (raw === undefined) continue
      if (!Object.hasOwn(schema, key)) return false
      const descriptor = schema[key]
      if (!descriptor) return false
      if (descriptor.kind === "attr") {
        if (
          !Object.hasOwn(
            FAMILY_ATTR_VALIDATORS,
            descriptor.familyTokenPrefix
          ) ||
          !FAMILY_ATTR_VALIDATORS[descriptor.familyTokenPrefix](raw)
        ) {
          return false
        }
      } else if (descriptor.modeScoped) {
        if (!isModeScopedValue(raw)) return false
      } else if (!isString(raw)) {
        return false
      }
    }
  }
  return true
}

function isThemeComponentOverrides(
  value: unknown
): value is ThemeComponentOverrides {
  if (!isRecord(value)) return false
  for (const [componentId, overrides] of Object.entries(value)) {
    if (overrides === undefined) continue
    if (!isComponentOverrideId(componentId) || !isRecord(overrides)) {
      return false
    }
    const tokens = COMPONENT_OVERRIDE_REGISTRY[componentId].tokens as Record<
      string,
      ComponentOverrideTokenDescriptor | undefined
    >
    for (const [key, raw] of Object.entries(overrides)) {
      if (raw === undefined) continue
      if (!Object.hasOwn(tokens, key)) return false
      const descriptor = tokens[key]
      if (!descriptor) return false
      if (descriptor.modeScoped) {
        if (!isModeScopedValue(raw)) return false
      } else if (!isString(raw)) {
        return false
      }
    }
  }
  return true
}

function isAppliedMix(
  value: unknown
): value is Partial<Record<ThemeDomain, string>> {
  if (!isRecord(value)) return false
  let definedCount = 0
  for (const [key, entry] of Object.entries(value)) {
    if (!isThemeDomain(key)) return false
    if (entry === undefined) continue
    if (!isString(entry)) return false
    definedCount += 1
  }
  return definedCount > 0
}

const THEME_STATE_KEYS: ReadonlySet<string> = new Set([
  "presetId",
  "appliedMix",
  "currentMode",
  "color",
  "typography",
  "framing",
  "finish",
  "interaction",
  "familyOverrides",
  "componentOverrides",
])

function isThemeState(value: unknown): value is ThemeState {
  return (
    isRecord(value) &&
    hasOnlyAllowedKeys(value, THEME_STATE_KEYS) &&
    isThemeColorDomain(value.color, true) &&
    isThemeTypographyDomain(value.typography) &&
    isThemeFramingDomain(value.framing) &&
    isThemeFinishDomain(value.finish) &&
    isThemeInteractionDomain(value.interaction) &&
    isThemeFamilyOverrides(value.familyOverrides) &&
    isThemeComponentOverrides(value.componentOverrides) &&
    (value.currentMode === "light" || value.currentMode === "dark") &&
    (value.presetId === null || isString(value.presetId)) &&
    (value.appliedMix === undefined || isAppliedMix(value.appliedMix))
  )
}

const PRESET_BASELINE_KEYS: ReadonlySet<string> = new Set([
  "presetId",
  "color",
  "typography",
  "framing",
  "finish",
  "interaction",
  "familyOverrides",
  "componentOverrides",
])

function isPresetBaseline(value: unknown): value is PresetBaseline {
  return (
    isRecord(value) &&
    hasOnlyAllowedKeys(value, PRESET_BASELINE_KEYS) &&
    isString(value.presetId) &&
    isThemeColorDomain(value.color, false) &&
    isThemeTypographyDomain(value.typography) &&
    isThemeFramingDomain(value.framing) &&
    isThemeFinishDomain(value.finish) &&
    isThemeInteractionDomain(value.interaction) &&
    isThemeFamilyOverrides(value.familyOverrides) &&
    isThemeComponentOverrides(value.componentOverrides)
  )
}

export function isPersistedEditorState(
  value: unknown
): value is PersistedEditorState {
  return (
    isRecord(value) &&
    isThemeState(value.themeState) &&
    (value.presetBaseline === undefined ||
      value.presetBaseline === null ||
      isPresetBaseline(value.presetBaseline))
  )
}
