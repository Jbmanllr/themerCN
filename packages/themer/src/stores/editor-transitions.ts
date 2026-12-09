// Pure v2 5-domain state transition and merge reducers for `stores/editor-store.ts`.
//
// Contract:
// - Pure `stores` helper module (ADR 0003); zero Zustand subscriptions, zero
//   DOM writes, zero storage reads/writes.
// - Separates complete Theme snapshot replacement (`normalizeThemeSnapshot`)
//   from sparse patch merging (`mergeImportedPayload`) and Guardrails patches
//   (`applyHarmonizePatchToState`).
// - Preserves `base.color` (including `color.checkpoint` and `hslAdjustments`)
//   whenever a sparse patch touches no color-domain properties.
// - Deep-merges `familyOverrides`, `componentOverrides` (including leaf
//   `ModeScopedValue` records), `finish.shadows`, and `typography.darkFonts`.

import {
  DEFAULT_CUSTOM_SHADOW_SCALE,
  defaultHSLAdjustments,
} from "../config/defaults"
import { getExtraColorKeys } from "../config/extra-colors"
import { collapseAppliedMix, hasPreset, resolvePreset } from "../config/presets"
import { isRecord } from "../config/settings"
import {
  omitUndefinedKeys,
  pruneComponentOverrides,
  pruneDarkFonts,
  pruneFamilyOverrides,
  pruneFinishDomain,
  pruneFramingDomain,
  pruneInteractionDomain,
  pruneTypographyDomain,
  resolveCustomShadowScale,
} from "../config/theme-normalization"
import type {
  ApplyScope,
  ColorTransformCheckpoint,
  CustomShadowScale,
  EditorStoreState,
  HarmonizePatch,
  ImportedThemePayload,
  PartialCustomShadowScale,
  ThemeColorDomain,
  ThemeColorTokens,
  ThemeComparable,
  ThemeComponentOverrides,
  ThemeDomain,
  ThemeFamilyOverrides,
  ThemeFinishDomain,
  ThemeFramingDomain,
  ThemeInteractionDomain,
  ThemeMode,
  ThemeShadowKey,
  ThemeState,
  ThemeTypographyDomain,
} from "../types"
import {
  APPLY_SCOPE_FULL,
  isFullApplyScope,
  normalizeApplyScope,
} from "../types/design-axes"
import {
  applyColorTransforms,
  applyNeutralTintToMode,
  isColorRoleAffectedByActiveTransforms,
} from "../utils/color-transforms"
import {
  isSidebarColorKey,
  resolveEffectiveColor,
  unbindSyncedSidebar,
} from "../utils/effective-color"
import { isIdentityHslAdjustment } from "../utils/hsl-adjust"
import { baselineOf } from "./persisted-state"

export function putOnPreset(
  presetId: string,
  resolved: ThemeComparable,
  currentMode: ThemeMode
): Pick<EditorStoreState, "themeState" | "presetBaseline"> {
  const themeState: ThemeState = {
    color: resolved.color,
    typography: resolved.typography,
    framing: resolved.framing,
    finish: resolved.finish,
    interaction: resolved.interaction,
    familyOverrides: resolved.familyOverrides,
    componentOverrides: resolved.componentOverrides,
    currentMode,
    presetId,
  }
  return {
    themeState,
    presetBaseline: baselineOf(themeState),
  }
}

export function withOptionalAppliedMix(
  state: ThemeState,
  appliedMix: Partial<Record<ThemeDomain, string>> | undefined
): ThemeState {
  if (appliedMix === undefined) {
    if (!("appliedMix" in state)) return state
    const copy = { ...state }
    delete copy.appliedMix
    return copy
  }
  return { ...state, appliedMix }
}

/**
 * Pure scoped Preset commit reducer shared by `applyThemePreset` and live
 * hover/keyboard previews (`previewThemeState`).
 * - Full scope (all 5 domains): replaces all 5 domains + overrides, sets
 *   `presetId = targetId`, omits `appliedMix`.
 * - Partial scope: replaces only unlocked domains, preserves locked domains &
 *   overrides, keeps `presetId` anchored, and tracks/collapses `appliedMix`.
 */
export function reduceScopedPreset(
  current: ThemeState,
  presetId: string,
  scope: ApplyScope = APPLY_SCOPE_FULL
): ThemeState {
  if (!hasPreset(presetId)) return current
  const normalizedScope = normalizeApplyScope(scope)
  const target = resolvePreset(presetId)

  if (isFullApplyScope(normalizedScope)) {
    return {
      color: target.color,
      typography: target.typography,
      framing: target.framing,
      finish: target.finish,
      interaction: target.interaction,
      familyOverrides: target.familyOverrides,
      componentOverrides: target.componentOverrides,
      currentMode: current.currentMode,
      presetId,
    }
  }

  const scopeSet = new Set<ThemeDomain>(normalizedScope)
  const nextMix: Partial<Record<ThemeDomain, string>> = {
    ...(current.appliedMix ?? {}),
  }
  for (const domain of normalizedScope) {
    nextMix[domain] = presetId
  }

  const nextColor = scopeSet.has("color") ? target.color : current.color
  const nextTypography = scopeSet.has("typography")
    ? target.typography
    : current.typography
  const nextFraming = scopeSet.has("framing") ? target.framing : current.framing
  const nextFinish = scopeSet.has("finish") ? target.finish : current.finish
  const nextInteraction = scopeSet.has("interaction")
    ? target.interaction
    : current.interaction

  const collapsedMix = collapseAppliedMix(
    nextMix,
    current.presetId,
    nextColor.paletteId
  )

  return withOptionalAppliedMix(
    {
      ...current,
      color: nextColor,
      typography: nextTypography,
      framing: nextFraming,
      finish: nextFinish,
      interaction: nextInteraction,
    },
    collapsedMix
  )
}

export function applyReversibleColorTransforms(
  color: ThemeColorDomain,
  nextValues: {
    neutralTint?: ThemeColorDomain["neutralTint"]
    contrastLevel?: ThemeColorDomain["contrastLevel"]
    accentChroma?: ThemeColorDomain["accentChroma"]
    hslAdjustments?: ThemeColorDomain["hslAdjustments"]
  }
): ThemeColorDomain {
  const nextNeutralTint = nextValues.neutralTint ?? color.neutralTint
  const nextContrastLevel = nextValues.contrastLevel ?? color.contrastLevel
  const nextAccentChroma = nextValues.accentChroma ?? color.accentChroma
  const nextHsl = nextValues.hslAdjustments ?? color.hslAdjustments

  const checkpoint: ColorTransformCheckpoint = color.checkpoint ?? {
    light: color.light,
    dark: color.dark,
    baseNeutralTint: color.neutralTint,
    baseContrastLevel: color.contrastLevel,
    baseAccentChroma: color.accentChroma,
  }

  const returnsToBaseline =
    nextNeutralTint === checkpoint.baseNeutralTint &&
    nextContrastLevel === checkpoint.baseContrastLevel &&
    nextAccentChroma === checkpoint.baseAccentChroma &&
    isIdentityHslAdjustment(nextHsl)

  if (returnsToBaseline) {
    const rest = { ...color }
    delete rest.checkpoint
    return {
      ...rest,
      light: checkpoint.light,
      dark: checkpoint.dark,
      neutralTint: nextNeutralTint,
      contrastLevel: nextContrastLevel,
      accentChroma: nextAccentChroma,
      hslAdjustments: defaultHSLAdjustments,
    }
  }

  const transformed = applyColorTransforms(
    { light: checkpoint.light, dark: checkpoint.dark },
    {
      neutralTint: nextNeutralTint,
      baseNeutralTint: checkpoint.baseNeutralTint,
      contrastLevel: nextContrastLevel,
      baseContrastLevel: checkpoint.baseContrastLevel,
      accentChroma: nextAccentChroma,
      baseAccentChroma: checkpoint.baseAccentChroma,
      hslAdjustments: nextHsl,
      extraColorKeys: getExtraColorKeys(),
    }
  )

  return {
    ...color,
    light: transformed.light,
    dark: transformed.dark,
    neutralTint: nextNeutralTint,
    contrastLevel: nextContrastLevel,
    accentChroma: nextAccentChroma,
    hslAdjustments: nextHsl,
    checkpoint,
  }
}

export function applySingleColorEdit(
  color: ThemeColorDomain,
  mode: ThemeMode,
  key: string,
  value: string
): ThemeColorDomain {
  const extraColorKeys = getExtraColorKeys()
  const cp = color.checkpoint

  if (cp) {
    const affected = isColorRoleAffectedByActiveTransforms(key, color)
    if (!affected) {
      let nextCpMode: ThemeColorTokens = { ...cp[mode], [key]: value }
      if (
        key === "primary" &&
        color.neutralTint === "auto" &&
        cp.baseNeutralTint === "auto"
      ) {
        nextCpMode = applyNeutralTintToMode(nextCpMode, "auto")
      }
      const nextCheckpoint: ColorTransformCheckpoint = {
        ...cp,
        [mode]: nextCpMode,
      }
      const recomputed = applyColorTransforms(
        { light: nextCheckpoint.light, dark: nextCheckpoint.dark },
        {
          neutralTint: color.neutralTint,
          baseNeutralTint: nextCheckpoint.baseNeutralTint,
          contrastLevel: color.contrastLevel,
          baseContrastLevel: nextCheckpoint.baseContrastLevel,
          accentChroma: color.accentChroma,
          baseAccentChroma: nextCheckpoint.baseAccentChroma,
          hslAdjustments: color.hslAdjustments,
          extraColorKeys,
        }
      )
      return {
        ...color,
        light: recomputed.light,
        dark: recomputed.dark,
        checkpoint: nextCheckpoint,
      }
    }

    // Affected by an active transform: bake current displayed colours as the
    // new baseline (`checkpoint` omitted, neutral HSL) and apply the edit.
    let nextModeTokens: ThemeColorTokens = { ...color[mode], [key]: value }
    if (key === "primary" && color.neutralTint === "auto") {
      nextModeTokens = applyNeutralTintToMode(nextModeTokens, "auto")
    }
    const rest = { ...color }
    delete rest.checkpoint
    return {
      ...rest,
      [mode]: nextModeTokens,
      hslAdjustments: defaultHSLAdjustments,
    }
  }

  let nextModeTokens: ThemeColorTokens = { ...color[mode], [key]: value }
  if (key === "primary" && color.neutralTint === "auto") {
    nextModeTokens = applyNeutralTintToMode(nextModeTokens, "auto")
  }
  return {
    ...color,
    [mode]: nextModeTokens,
  }
}

export function clearDomainPins(
  state: ThemeState,
  domain?: ThemeDomain | readonly ThemeDomain[]
): ThemeState {
  const clearAll = domain === undefined
  const domainSet =
    typeof domain === "string"
      ? new Set<ThemeDomain>([domain])
      : domain !== undefined
        ? new Set<ThemeDomain>(domain)
        : null
  const includes = (target: ThemeDomain) =>
    clearAll || (domainSet !== null && domainSet.has(target))

  let nextTypography = state.typography
  let nextFraming = state.framing
  let nextFinish = state.finish
  let nextInteraction = state.interaction

  if (includes("typography")) {
    if (
      state.typography.typeScale !== undefined ||
      state.typography.headingWeight !== undefined ||
      state.typography.iconStroke !== undefined
    ) {
      const rest = { ...state.typography }
      delete rest.typeScale
      delete rest.headingWeight
      delete rest.iconStroke
      nextTypography = rest
    }
  }

  if (includes("framing")) {
    if (
      state.framing.cornerShape !== undefined ||
      state.framing.radiusMode !== "concentric" ||
      state.framing.framePad !== undefined ||
      state.framing.radiusOuterPx !== undefined ||
      state.framing.radiusInnerPx !== undefined ||
      state.framing.segmentedGapPx !== undefined
    ) {
      const rest = { ...state.framing, radiusMode: "concentric" as const }
      delete rest.cornerShape
      delete rest.framePad
      delete rest.radiusOuterPx
      delete rest.radiusInnerPx
      delete rest.segmentedGapPx
      nextFraming = rest
    }
  }

  if (includes("finish")) {
    const kept: ThemeFinishDomain = omitUndefinedKeys({
      profile: state.finish.profile,
      fieldFill: state.finish.fieldFill,
      shadows: state.finish.shadows,
    })
    if (Object.keys(state.finish).length !== Object.keys(kept).length) {
      nextFinish = kept
    }
  }

  if (includes("interaction")) {
    if (
      state.interaction.stateResponse !== undefined ||
      state.interaction.focusRing !== undefined
    ) {
      const rest = { ...state.interaction }
      delete rest.stateResponse
      delete rest.focusRing
      nextInteraction = rest
    }
  }

  if (
    nextTypography === state.typography &&
    nextFraming === state.framing &&
    nextFinish === state.finish &&
    nextInteraction === state.interaction
  ) {
    return state
  }

  return {
    ...state,
    typography: nextTypography,
    framing: nextFraming,
    finish: nextFinish,
    interaction: nextInteraction,
  }
}

function setShadowGeometryField(
  base: CustomShadowScale,
  mode: ThemeMode,
  field: "blur" | "spread" | "offsetX" | "offsetY",
  value: string
): void {
  if (base[mode][field] !== undefined) {
    base[mode] = { ...base[mode], [field]: value }
  } else {
    base[field] = value
  }
}

export function updateCustomShadowScale(
  current: CustomShadowScale | undefined,
  key: ThemeShadowKey,
  value: string,
  mode: ThemeMode
): CustomShadowScale {
  const base: CustomShadowScale = current
    ? {
        ...current,
        light: { ...current.light },
        dark: { ...current.dark },
      }
    : {
        ...DEFAULT_CUSTOM_SHADOW_SCALE,
        light: { ...DEFAULT_CUSTOM_SHADOW_SCALE.light },
        dark: { ...DEFAULT_CUSTOM_SHADOW_SCALE.dark },
      }

  switch (key) {
    case "shadow-color":
      base[mode] = { ...base[mode], color: value }
      break
    case "shadow-opacity":
      base[mode] = { ...base[mode], opacity: value }
      break
    case "shadow-blur":
      setShadowGeometryField(base, mode, "blur", value)
      break
    case "shadow-spread":
      setShadowGeometryField(base, mode, "spread", value)
      break
    case "shadow-offset-x":
      setShadowGeometryField(base, mode, "offsetX", value)
      break
    case "shadow-offset-y":
      setShadowGeometryField(base, mode, "offsetY", value)
      break
  }

  return base
}

function isPlainModeRecord(
  value: unknown
): value is { light?: string; dark?: string } {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function mergeModeScopedLeaf(existing: unknown, incoming: unknown): unknown {
  if (incoming === undefined) return undefined
  if (typeof incoming === "string") return incoming
  if (!isPlainModeRecord(incoming)) return incoming

  const merged: { light?: string; dark?: string } =
    typeof existing === "string"
      ? { light: existing, dark: existing }
      : isPlainModeRecord(existing)
        ? { ...existing }
        : {}

  if ("light" in incoming) {
    if (incoming.light === undefined) delete merged.light
    else merged.light = incoming.light
  }
  if ("dark" in incoming) {
    if (incoming.dark === undefined) delete merged.dark
    else merged.dark = incoming.dark
  }
  if (merged.light === undefined && merged.dark === undefined) return undefined
  return merged
}

/**
 * Leaf-level merge for Tier 2 `familyOverrides` and Tier 3 `componentOverrides`:
 * preserves sibling token keys and opposing `ModeScopedValue` modes while
 * treating explicit `undefined` values (at scope or key level) as deletions.
 */
function mergeScopedOverridesMap<
  T extends Partial<Record<string, object | undefined>>,
>(base: T, patch: { [K in keyof T]?: T[K] | undefined }): T {
  const merged: Record<string, Record<string, unknown>> = {}
  for (const [scopeId, existing] of Object.entries(base)) {
    if (isRecord(existing)) {
      merged[scopeId] = { ...existing }
    }
  }
  for (const [scopeId, patchEntry] of Object.entries(patch)) {
    if (patchEntry === undefined) {
      delete merged[scopeId]
      continue
    }
    if (!isRecord(patchEntry)) continue
    const nextEntry: Record<string, unknown> = { ...(merged[scopeId] ?? {}) }
    for (const [key, incoming] of Object.entries(patchEntry)) {
      if (incoming === undefined) {
        delete nextEntry[key]
      } else {
        const nextVal = mergeModeScopedLeaf(nextEntry[key], incoming)
        if (nextVal === undefined) delete nextEntry[key]
        else nextEntry[key] = nextVal
      }
    }
    merged[scopeId] = nextEntry
  }
  return merged as T
}

function mergeCustomShadowScale(
  base: CustomShadowScale | undefined,
  partial: PartialCustomShadowScale
): CustomShadowScale | undefined {
  if (!base) return resolveCustomShadowScale(partial)
  const mergedPartial: PartialCustomShadowScale = {
    blur: partial.blur ?? base.blur,
    spread: partial.spread ?? base.spread,
    offsetX: partial.offsetX ?? base.offsetX,
    offsetY: partial.offsetY ?? base.offsetY,
    light: {
      ...base.light,
      ...(partial.light ? omitUndefinedKeys(partial.light) : {}),
    },
    dark: {
      ...base.dark,
      ...(partial.dark ? omitUndefinedKeys(partial.dark) : {}),
    },
  }
  return resolveCustomShadowScale(mergedPartial)
}

function hasColorPayloadChanges(
  color: ImportedThemePayload["color"]
): color is NonNullable<ImportedThemePayload["color"]> {
  if (!color) return false
  const hasLight =
    color.light !== undefined && Object.keys(color.light).length > 0
  const hasDark = color.dark !== undefined && Object.keys(color.dark).length > 0
  return (
    hasLight ||
    hasDark ||
    color.paletteId !== undefined ||
    color.neutralTint !== undefined ||
    color.contrastLevel !== undefined ||
    color.accentChroma !== undefined ||
    color.regionPolarity !== undefined ||
    color.hslAdjustments !== undefined ||
    color.checkpoint !== undefined
  )
}

export function mergeImportedPayload(
  base: ThemeState,
  payload: ImportedThemePayload
): ThemeState {
  // Color domain: preserve `base.color` (including `checkpoint` & `hslAdjustments`)
  // untouched when the payload introduces no color-domain changes.
  let nextColor: ThemeColorDomain = base.color
  if (hasColorPayloadChanges(payload.color)) {
    const baseColorClean = { ...base.color }
    delete baseColorClean.checkpoint
    const light: ThemeColorTokens = payload.color.light
      ? { ...baseColorClean.light, ...payload.color.light }
      : baseColorClean.light
    const dark: ThemeColorTokens = payload.color.dark
      ? { ...baseColorClean.dark, ...payload.color.dark }
      : baseColorClean.dark
    nextColor = {
      ...baseColorClean,
      paletteId:
        payload.color.paletteId !== undefined
          ? payload.color.paletteId
          : baseColorClean.paletteId,
      light,
      dark,
      neutralTint: payload.color.neutralTint ?? baseColorClean.neutralTint,
      contrastLevel:
        payload.color.contrastLevel ?? baseColorClean.contrastLevel,
      accentChroma: payload.color.accentChroma ?? baseColorClean.accentChroma,
      regionPolarity:
        payload.color.regionPolarity ?? baseColorClean.regionPolarity,
      hslAdjustments: payload.color.hslAdjustments ?? defaultHSLAdjustments,
      ...(payload.color.checkpoint
        ? { checkpoint: payload.color.checkpoint }
        : {}),
    }
  }

  // Typography domain
  let nextTypography: ThemeTypographyDomain = base.typography
  if (payload.typography) {
    const fonts = payload.typography.fonts
      ? { ...base.typography.fonts, ...payload.typography.fonts }
      : base.typography.fonts
    const darkFonts =
      "darkFonts" in payload.typography
        ? payload.typography.darkFonts
          ? pruneDarkFonts(fonts, {
              ...(base.typography.darkFonts ?? {}),
              ...payload.typography.darkFonts,
            })
          : undefined
        : base.typography.darkFonts
    nextTypography = pruneTypographyDomain({
      ...base.typography,
      ...payload.typography,
      fonts,
      darkFonts,
    })
  }

  // Framing domain
  let nextFraming: ThemeFramingDomain = base.framing
  if (payload.framing) {
    nextFraming = pruneFramingDomain({
      ...base.framing,
      ...payload.framing,
    })
  }

  // Finish domain
  let nextFinish: ThemeFinishDomain = base.finish
  if (payload.finish) {
    const { shadows: partialShadows, ...restFinish } = payload.finish
    const shadows =
      "shadows" in payload.finish
        ? partialShadows !== undefined
          ? mergeCustomShadowScale(base.finish.shadows, partialShadows)
          : undefined
        : base.finish.shadows
    nextFinish = pruneFinishDomain({
      ...base.finish,
      ...restFinish,
      shadows,
    })
  }

  // Interaction domain
  let nextInteraction: ThemeInteractionDomain = base.interaction
  if (payload.interaction) {
    nextInteraction = pruneInteractionDomain({
      ...base.interaction,
      ...payload.interaction,
    })
  }

  const nextFamilyOverrides: ThemeFamilyOverrides = payload.familyOverrides
    ? pruneFamilyOverrides(
        mergeScopedOverridesMap(base.familyOverrides, payload.familyOverrides)
      )
    : base.familyOverrides

  const nextComponentOverrides: ThemeComponentOverrides =
    payload.componentOverrides
      ? pruneComponentOverrides(
          mergeScopedOverridesMap(
            base.componentOverrides,
            payload.componentOverrides
          )
        )
      : base.componentOverrides

  const nextPresetId =
    payload.presetId !== undefined ? payload.presetId : base.presetId

  return withOptionalAppliedMix(
    {
      ...base,
      color: nextColor,
      typography: nextTypography,
      framing: nextFraming,
      finish: nextFinish,
      interaction: nextInteraction,
      familyOverrides: nextFamilyOverrides,
      componentOverrides: nextComponentOverrides,
      presetId: nextPresetId,
    },
    payload.appliedMix !== undefined ? payload.appliedMix : base.appliedMix
  )
}

/**
 * Canonicalize a complete replacement `ThemeState` snapshot while preserving
 * the active editor `currentMode` and omitting absent optional fields.
 */
export function normalizeThemeSnapshot(
  snapshot: ThemeState,
  currentMode: ThemeMode
): ThemeState {
  const color: ThemeColorDomain = snapshot.color.checkpoint
    ? { ...snapshot.color }
    : omitUndefinedKeys({ ...snapshot.color, checkpoint: undefined })
  const normalized: ThemeState = {
    presetId: snapshot.presetId,
    currentMode,
    color,
    typography: pruneTypographyDomain(snapshot.typography),
    framing: pruneFramingDomain(snapshot.framing),
    finish: pruneFinishDomain(snapshot.finish),
    interaction: pruneInteractionDomain(snapshot.interaction),
    familyOverrides: pruneFamilyOverrides(snapshot.familyOverrides),
    componentOverrides: pruneComponentOverrides(snapshot.componentOverrides),
  }
  return withOptionalAppliedMix(normalized, snapshot.appliedMix)
}

function patchTouchesSidebarToken(
  colorPatch: NonNullable<HarmonizePatch["color"]>
): boolean {
  if (colorPatch.light) {
    for (const key of Object.keys(colorPatch.light)) {
      if (isSidebarColorKey(key)) return true
    }
  }
  if (colorPatch.dark) {
    for (const key of Object.keys(colorPatch.dark)) {
      if (isSidebarColorKey(key)) return true
    }
  }
  return false
}

function applySurgicalColorPatch(
  baseColor: ThemeColorDomain,
  colorPatch: NonNullable<HarmonizePatch["color"]>
): ThemeColorDomain {
  let nextColor = baseColor
  if (
    colorPatch.regionPolarity !== undefined &&
    colorPatch.regionPolarity !== nextColor.regionPolarity
  ) {
    nextColor = { ...nextColor, regionPolarity: colorPatch.regionPolarity }
  }

  const lightChanges: Array<[string, string]> = []
  if (colorPatch.light) {
    for (const [key, value] of Object.entries(colorPatch.light)) {
      if (value !== undefined && nextColor.light[key] !== value) {
        lightChanges.push([key, value])
      }
    }
  }
  const darkChanges: Array<[string, string]> = []
  if (colorPatch.dark) {
    for (const [key, value] of Object.entries(colorPatch.dark)) {
      if (value !== undefined && nextColor.dark[key] !== value) {
        darkChanges.push([key, value])
      }
    }
  }

  if (lightChanges.length === 0 && darkChanges.length === 0) {
    return nextColor
  }

  const extraColorKeys = getExtraColorKeys()
  const cp = nextColor.checkpoint
  if (cp) {
    const anyAffected =
      lightChanges.some(([key]) =>
        isColorRoleAffectedByActiveTransforms(key, nextColor)
      ) ||
      darkChanges.some(([key]) =>
        isColorRoleAffectedByActiveTransforms(key, nextColor)
      )
    if (!anyAffected) {
      let nextCpLight: ThemeColorTokens =
        lightChanges.length > 0
          ? { ...cp.light, ...Object.fromEntries(lightChanges) }
          : cp.light
      let nextCpDark: ThemeColorTokens =
        darkChanges.length > 0
          ? { ...cp.dark, ...Object.fromEntries(darkChanges) }
          : cp.dark
      if (nextColor.neutralTint === "auto" && cp.baseNeutralTint === "auto") {
        if (lightChanges.some(([k]) => k === "primary")) {
          nextCpLight = applyNeutralTintToMode(nextCpLight, "auto")
        }
        if (darkChanges.some(([k]) => k === "primary")) {
          nextCpDark = applyNeutralTintToMode(nextCpDark, "auto")
        }
      }
      const nextCheckpoint: ColorTransformCheckpoint = {
        ...cp,
        light: nextCpLight,
        dark: nextCpDark,
      }
      const recomputed = applyColorTransforms(
        { light: nextCheckpoint.light, dark: nextCheckpoint.dark },
        {
          neutralTint: nextColor.neutralTint,
          baseNeutralTint: nextCheckpoint.baseNeutralTint,
          contrastLevel: nextColor.contrastLevel,
          baseContrastLevel: nextCheckpoint.baseContrastLevel,
          accentChroma: nextColor.accentChroma,
          baseAccentChroma: nextCheckpoint.baseAccentChroma,
          hslAdjustments: nextColor.hslAdjustments,
          extraColorKeys,
        }
      )
      return {
        ...nextColor,
        light: recomputed.light,
        dark: recomputed.dark,
        checkpoint: nextCheckpoint,
      }
    }

    let nextLight: ThemeColorTokens =
      lightChanges.length > 0
        ? { ...nextColor.light, ...Object.fromEntries(lightChanges) }
        : nextColor.light
    let nextDark: ThemeColorTokens =
      darkChanges.length > 0
        ? { ...nextColor.dark, ...Object.fromEntries(darkChanges) }
        : nextColor.dark
    if (nextColor.neutralTint === "auto") {
      if (lightChanges.some(([k]) => k === "primary")) {
        nextLight = applyNeutralTintToMode(nextLight, "auto")
      }
      if (darkChanges.some(([k]) => k === "primary")) {
        nextDark = applyNeutralTintToMode(nextDark, "auto")
      }
    }
    const rest = { ...nextColor }
    delete rest.checkpoint
    return {
      ...rest,
      light: nextLight,
      dark: nextDark,
      hslAdjustments: defaultHSLAdjustments,
    }
  }

  let nextLight: ThemeColorTokens =
    lightChanges.length > 0
      ? { ...nextColor.light, ...Object.fromEntries(lightChanges) }
      : nextColor.light
  let nextDark: ThemeColorTokens =
    darkChanges.length > 0
      ? { ...nextColor.dark, ...Object.fromEntries(darkChanges) }
      : nextColor.dark
  if (nextColor.neutralTint === "auto") {
    if (lightChanges.some(([k]) => k === "primary")) {
      nextLight = applyNeutralTintToMode(nextLight, "auto")
    }
    if (darkChanges.some(([k]) => k === "primary")) {
      nextDark = applyNeutralTintToMode(nextDark, "auto")
    }
  }
  return {
    ...nextColor,
    light: nextLight,
    dark: nextDark,
    hslAdjustments: isIdentityHslAdjustment(nextColor.hslAdjustments)
      ? nextColor.hslAdjustments
      : defaultHSLAdjustments,
  }
}

/**
 * Apply a multi-domain Guardrails Harmonize or Auto-Fix patch onto `current`:
 * - Unbinds `synced-sidebar` atomically (materializing `checkpoint` too)
 *   whether `regionPolarity: "matched"` is explicitly in the patch or implied
 *   by sidebar token edits.
 * - Routes light-mode inverted-sidebar / inverted-overlays patches to `dark`
 *   so visible tokens actually change.
 * - Preserves reversible `color.checkpoint` in lockstep via
 *   `isColorRoleAffectedByActiveTransforms` for surgical colour-token patches
 *   that do not touch affected transform roles, and bakes cleanly otherwise.
 * - Shares leaf-level override merge & `undefined` deletion across Tier 2/3.
 */
export function applyHarmonizePatchToState(
  current: ThemeState,
  patch: HarmonizePatch
): ThemeState {
  let effectiveBase = current
  let normalizedColorPatch = patch.color

  if (patch.color) {
    const shouldUnbindSyncedSidebar =
      current.color.regionPolarity === "synced-sidebar" &&
      (patch.color.regionPolarity === "matched" ||
        (patch.color.regionPolarity === undefined &&
          patchTouchesSidebarToken(patch.color)))
    if (shouldUnbindSyncedSidebar) {
      effectiveBase = {
        ...current,
        color: unbindSyncedSidebar(current.color),
      }
    } else if (
      patch.color.regionPolarity === undefined &&
      patch.color.light &&
      (current.color.regionPolarity === "inverted-sidebar" ||
        current.color.regionPolarity === "inverted-overlays")
    ) {
      const nextLight: Partial<ThemeColorTokens> = {}
      const routedDark: Partial<ThemeColorTokens> = {
        ...(patch.color.dark ?? {}),
      }
      let rerouted = false

      for (const [key, value] of Object.entries(patch.color.light)) {
        if (value === undefined) continue
        const resolved = resolveEffectiveColor(current, "light", key)
        if (
          resolved.ownerMode === "dark" &&
          routedDark[resolved.ownerToken] === undefined
        ) {
          routedDark[resolved.ownerToken] = value
          rerouted = true
        } else {
          nextLight[key] = value
        }
      }

      if (rerouted) {
        normalizedColorPatch = {
          ...patch.color,
          light: Object.keys(nextLight).length > 0 ? nextLight : undefined,
          dark: routedDark,
        }
      }
    }
  }

  if (
    normalizedColorPatch !== undefined &&
    normalizedColorPatch.paletteId === undefined &&
    normalizedColorPatch.neutralTint === undefined &&
    normalizedColorPatch.contrastLevel === undefined &&
    normalizedColorPatch.accentChroma === undefined &&
    normalizedColorPatch.hslAdjustments === undefined
  ) {
    const nextColor = applySurgicalColorPatch(
      effectiveBase.color,
      normalizedColorPatch
    )
    effectiveBase =
      nextColor === effectiveBase.color
        ? effectiveBase
        : { ...effectiveBase, color: nextColor }
    normalizedColorPatch = undefined
  }

  return mergeImportedPayload(effectiveBase, {
    color: normalizedColorPatch,
    typography: patch.typography,
    framing: patch.framing,
    finish: patch.finish,
    interaction: patch.interaction,
    familyOverrides: patch.familyOverrides,
    componentOverrides: patch.componentOverrides,
  })
}
