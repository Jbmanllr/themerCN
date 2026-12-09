"use client"

// The v2 5-domain Theme editor store: orthogonal Color, Typography, Framing &
// Geometry, Finish & Depth, and Motion & Interaction domains plus Tier 2
// Family Overrides, Tier 3 Component Overrides, conditional in-domain
// `color.checkpoint`, composable ApplyScope remixing, per-domain Custom Mix
// provenance, 1-click OKLCH Brand Accent, non-destructive `synced-sidebar`
// unbind, pin preservation, transient non-persisted `previewThemeState`, and
// bounded undo/redo.
//
// Contract:
// - `color.checkpoint` lives inside `ThemeState.color` ONLY while a reversible
//   colour transform (`neutralTint`, `contrastLevel`, `accentChroma`, or
//   `hslAdjustments`) diverges from baseline, capturing automatically in undo
//   history and persistence.
// - `previewThemeState` is strictly non-persisted and excluded from undo
//   history (`withoutPersistingTransient`); every real Theme commit clears it
//   automatically to `null`.
// - `synced-sidebar` never mutates authored sidebar colour values; direct edit
//   of a synced sidebar token unbinds atomically in a single undo entry.
// - Ordinary Design Axis switches never wipe Explicit Pins.
// - `setThemeState` does zero `isDeepEqual` calls on normal edits (`Store action`
//   ADR 0002 contract).
//
// See: packages/themer/ARCHITECTURE.md (EditorStore)

import { create } from "zustand"
import { persist } from "zustand/middleware"
import { EDITOR_STATE_VERSION, getStorageKeys } from "../config/constants"
import {
  DEFAULT_CUSTOM_SHADOW_SCALE,
  defaultHSLAdjustments,
  defaultThemeState,
} from "../config/defaults"
import { getExtraColorKeys } from "../config/extra-colors"
import { hasPalette, resolveColorPalette } from "../config/palettes"
import {
  collapseAppliedMix,
  getDefaultPresetId,
  hasPreset,
  resolvePreset,
} from "../config/presets"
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
import { TYPOGRAPHY_PAIRING_FONTS } from "../config/typography-pairings"
import {
  comparableOf,
  isUntouchedPreset,
  shouldAdoptPreset,
} from "../selectors/editor-selectors"
import type {
  ApplyScope,
  ColorTransformCheckpoint,
  ComponentFamilyId,
  ComponentOverrideId,
  ComponentOverrideKey,
  ComponentOverrideValue,
  CustomShadowScale,
  EditorStore,
  EditorStoreState,
  FamilyOverrideKey,
  FamilyOverrideValue,
  HistoryEntry,
  ImportedThemePayload,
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
  FRAMING_RECIPES,
  coerceFrameComposition,
  coerceFrameEnvelopeSwitch,
  isFullApplyScope,
  normalizeApplyScope,
} from "../types/design-axes"
import { COMPONENT_OVERRIDE_REGISTRY } from "../types/slot-registry"
import {
  applyColorTransforms,
  applyNeutralTintToMode,
  deriveBrandAccent,
  isColorRoleAffectedByActiveTransforms,
} from "../utils/color-transforms"
import { isDeepEqual } from "../utils/deep-equal"
import { SIDEBAR_SYNC_MAP, type SidebarColorKey } from "../utils/derive-surface"
import { isIdentityHslAdjustment } from "../utils/hsl-adjust"
import {
  baselineOf,
  createPersistOptions,
  getActiveHydrationMode,
  mergeEditorState,
  toPersistedEditorState,
  withoutPersistingTransient,
} from "./persisted-state"
import { usePreferencesStore } from "./preferences-store"

const SIDEBAR_SYNC_ENTRIES = Object.entries(SIDEBAR_SYNC_MAP) as Array<
  [SidebarColorKey, (typeof SIDEBAR_SYNC_MAP)[SidebarColorKey]]
>

function trimHistory(history: HistoryEntry[], limit: number): HistoryEntry[] {
  return history.length > limit ? history.slice(-limit) : history
}

function pushHistoryEntry(
  history: HistoryEntry[],
  previous: ThemeState,
  timestamp: number
): HistoryEntry[] {
  const limit = usePreferencesStore.getState().historyLimit
  const next = [...history, { state: previous, timestamp }]
  return trimHistory(next, limit)
}

function putOnPreset(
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

function withOptionalAppliedMix(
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

function copyColorTokens(tokens: ThemeColorTokens): ThemeColorTokens {
  return { ...tokens }
}

function materializeSyncedSidebarTokens(
  tokens: ThemeColorTokens
): ThemeColorTokens {
  const next = copyColorTokens(tokens)
  for (const [sidebarKey, baseKey] of SIDEBAR_SYNC_ENTRIES) {
    next[sidebarKey] = tokens[baseKey]
  }
  return next
}

function unbindSyncedSidebarOnColor(color: ThemeColorDomain): ThemeColorDomain {
  if (color.regionPolarity !== "synced-sidebar") return color
  const light = materializeSyncedSidebarTokens(color.light)
  const dark = materializeSyncedSidebarTokens(color.dark)
  const checkpoint = color.checkpoint
    ? {
        ...color.checkpoint,
        light: materializeSyncedSidebarTokens(color.checkpoint.light),
        dark: materializeSyncedSidebarTokens(color.checkpoint.dark),
      }
    : undefined
  return omitUndefinedKeys({
    ...color,
    light,
    dark,
    regionPolarity: "matched" as const,
    checkpoint,
  })
}

function applyReversibleColorTransforms(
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

function applySingleColorEdit(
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

function clearDomainPins(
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

function updateCustomShadowScale(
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
      base.blur = value
      delete base[mode].blur
      break
    case "shadow-spread":
      base.spread = value
      delete base[mode].spread
      break
    case "shadow-offset-x":
      base.offsetX = value
      delete base[mode].offsetX
      break
    case "shadow-offset-y":
      base.offsetY = value
      delete base[mode].offsetY
      break
  }

  return base
}

function mergeImportedPayload(
  base: ThemeState,
  payload: ImportedThemePayload
): ThemeState {
  // Color domain
  let nextColor: ThemeColorDomain = base.color
  if (payload.color) {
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
  } else if ("checkpoint" in base.color) {
    const rest = { ...base.color }
    delete rest.checkpoint
    nextColor = { ...rest, hslAdjustments: defaultHSLAdjustments }
  }

  // Typography domain
  let nextTypography: ThemeTypographyDomain = base.typography
  if (payload.typography) {
    const fonts = payload.typography.fonts
      ? { ...base.typography.fonts, ...payload.typography.fonts }
      : base.typography.fonts
    const darkFonts = payload.typography.darkFonts
      ? pruneDarkFonts(fonts, {
          ...(base.typography.darkFonts ?? {}),
          ...payload.typography.darkFonts,
        })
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
      partialShadows !== undefined
        ? resolveCustomShadowScale(partialShadows)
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
    ? pruneFamilyOverrides({
        ...base.familyOverrides,
        ...payload.familyOverrides,
      })
    : base.familyOverrides

  const nextComponentOverrides: ThemeComponentOverrides =
    payload.componentOverrides
      ? pruneComponentOverrides({
          ...base.componentOverrides,
          ...payload.componentOverrides,
        })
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

const initialState: EditorStoreState = {
  themeState: defaultThemeState,
  previewThemeState: null,
  presetBaseline: baselineOf(defaultThemeState),
  history: [],
  future: [],
  restoredFromStorage: false,
}

/**
 * v2 5-domain Theme editor store persisted to localStorage under
 * `<storageNamespace>:editor` (`EDITOR_STATE_VERSION = 2`).
 */
export const useEditorStore = create<EditorStore>()(
  persist(
    (set, get) => {
      const commitDebounced = (
        stateOrUpdater: ThemeState | ((prev: ThemeState) => ThemeState),
        extraPatch?: Partial<EditorStoreState>
      ) => {
        const oldThemeState = get().themeState
        const updatedState =
          typeof stateOrUpdater === "function"
            ? stateOrUpdater(oldThemeState)
            : stateOrUpdater
        const newState =
          updatedState === oldThemeState ? oldThemeState : updatedState

        // A change of light/dark mode only is not an edit: no undo entry and
        // redo is kept. Check mode first so normal edits do zero deep compares.
        if (
          newState !== oldThemeState &&
          oldThemeState.currentMode !== newState.currentMode
        ) {
          const oldWithoutMode = { ...oldThemeState, currentMode: undefined }
          const newWithoutMode = { ...newState, currentMode: undefined }
          if (isDeepEqual(oldWithoutMode, newWithoutMode)) {
            set({
              ...extraPatch,
              themeState: newState,
              previewThemeState: null,
            })
            return
          }
        }

        const currentTime = Date.now()
        const currentHistory = get().history
        const lastEntry =
          currentHistory.length > 0
            ? currentHistory[currentHistory.length - 1]
            : null
        const debounceMs = usePreferencesStore.getState().historyDebounceMs

        const shouldAddHistory =
          !lastEntry ||
          debounceMs === 0 ||
          currentTime - lastEntry.timestamp >= debounceMs

        const nextHistory = shouldAddHistory
          ? pushHistoryEntry(currentHistory, oldThemeState, currentTime)
          : currentHistory

        set({
          ...extraPatch,
          themeState: newState,
          previewThemeState: null,
          history: nextHistory,
          future: [],
        })
      }

      const commitAtomic = (
        nextState: ThemeState,
        extraPatch?: Partial<EditorStoreState>
      ) => {
        const oldThemeState = get().themeState
        if (nextState === oldThemeState && !extraPatch) {
          if (get().previewThemeState !== null) {
            withoutPersistingTransient(() => set({ previewThemeState: null }))
          }
          return
        }
        const nextHistory = pushHistoryEntry(
          get().history,
          oldThemeState,
          Date.now()
        )
        set({
          ...extraPatch,
          themeState: nextState,
          previewThemeState: null,
          history: nextHistory,
          future: [],
        })
      }

      return {
        ...initialState,

        setThemeState: (stateOrUpdater) => commitDebounced(stateOrUpdater),

        setPreviewThemeState: (next) => {
          if (get().previewThemeState === next) return
          withoutPersistingTransient(() => {
            set({ previewThemeState: next })
          })
        },

        applyThemePreset: (presetId, scope = APPLY_SCOPE_FULL) => {
          if (!hasPreset(presetId)) return
          const current = get().themeState
          const normalizedScope = normalizeApplyScope(scope)
          const nextState = reduceScopedPreset(
            current,
            presetId,
            normalizedScope
          )

          if (isFullApplyScope(normalizedScope)) {
            commitAtomic(nextState, { presetBaseline: baselineOf(nextState) })
          } else {
            commitAtomic(nextState)
          }
        },

        applyColorPalette: (paletteId) => {
          if (!hasPalette(paletteId)) return
          const current = get().themeState
          const palette = resolveColorPalette(paletteId)
          const nextColor: ThemeColorDomain = {
            paletteId: palette.paletteId,
            light: palette.light,
            dark: palette.dark,
            neutralTint: palette.neutralTint,
            contrastLevel: palette.contrastLevel,
            accentChroma: palette.accentChroma,
            regionPolarity: current.color.regionPolarity,
            hslAdjustments: defaultHSLAdjustments,
          }
          const nextMix: Partial<Record<ThemeDomain, string>> = {
            ...(current.appliedMix ?? {}),
            color: palette.paletteId,
          }
          const collapsedMix = collapseAppliedMix(
            nextMix,
            current.presetId,
            nextColor.paletteId
          )
          const nextState = withOptionalAppliedMix(
            { ...current, color: nextColor },
            collapsedMix
          )
          commitAtomic(nextState)
        },

        applyBrandAccent: (seedColor) => {
          const current = get().themeState
          const nextColor = deriveBrandAccent(
            current.color,
            seedColor,
            getExtraColorKeys()
          )
          if (!nextColor) return
          commitAtomic({ ...current, color: nextColor })
        },

        unbindSyncedSidebar: (edit) => {
          const current = get().themeState
          if (current.color.regionPolarity !== "synced-sidebar" && !edit) {
            return
          }
          let nextColor = unbindSyncedSidebarOnColor(current.color)
          if (edit) {
            const targetMode = edit.mode ?? current.currentMode
            nextColor = applySingleColorEdit(
              nextColor,
              targetMode,
              edit.key,
              edit.value
            )
          }
          commitAtomic({ ...current, color: nextColor })
        },

        updateColor: (key, value, mode) => {
          const current = get().themeState
          const targetMode = mode ?? current.currentMode
          // Direct edit of a synced sidebar swatch unbinds atomically in one
          // non-debounced undo step.
          if (
            current.color.regionPolarity === "synced-sidebar" &&
            Object.hasOwn(SIDEBAR_SYNC_MAP, key)
          ) {
            const unbound = unbindSyncedSidebarOnColor(current.color)
            const edited = applySingleColorEdit(unbound, targetMode, key, value)
            commitAtomic({ ...current, color: edited })
            return
          }
          const willBake =
            current.color.checkpoint !== undefined &&
            isColorRoleAffectedByActiveTransforms(key, current.color)
          const nextColor = applySingleColorEdit(
            current.color,
            targetMode,
            key,
            value
          )
          if (willBake) {
            commitAtomic({ ...current, color: nextColor })
          } else {
            commitDebounced({ ...current, color: nextColor })
          }
        },

        setColorTransform: (axis, value) => {
          const current = get().themeState
          if ((current.color[axis] as unknown) === value) return
          const nextColor = applyReversibleColorTransforms(current.color, {
            [axis]: value,
          })
          commitDebounced({ ...current, color: nextColor })
        },

        setRegionPolarity: (polarity) => {
          const current = get().themeState
          if (current.color.regionPolarity === polarity) return
          commitDebounced({
            ...current,
            color: { ...current.color, regionPolarity: polarity },
          })
        },

        setHslAdjustments: (adjustments) => {
          const current = get().themeState
          const nextColor = applyReversibleColorTransforms(current.color, {
            hslAdjustments: adjustments,
          })
          commitDebounced({ ...current, color: nextColor })
        },

        setTypographyPairing: (pairing) => {
          const current = get().themeState
          if (pairing === "custom") {
            if (current.typography.pairing === "custom") return
            commitDebounced({
              ...current,
              typography: { ...current.typography, pairing: "custom" },
            })
            return
          }
          const stacks = TYPOGRAPHY_PAIRING_FONTS[pairing]
          // Switching to a concrete pairing replaces fonts and clears sparse darkFonts.
          const restTypography = { ...current.typography }
          delete restTypography.darkFonts
          commitDebounced({
            ...current,
            typography: {
              ...restTypography,
              pairing,
              fonts: { ...stacks },
            },
          })
        },

        updateFontSlot: (slot, value, mode = "light") => {
          const current = get().themeState
          if (mode === "dark") {
            const nextDarkFonts = pruneDarkFonts(current.typography.fonts, {
              ...(current.typography.darkFonts ?? {}),
              [slot]: value,
            })
            const nextTypography = pruneTypographyDomain({
              ...current.typography,
              darkFonts: nextDarkFonts,
            })
            commitDebounced({ ...current, typography: nextTypography })
            return
          }
          const nextFonts = { ...current.typography.fonts, [slot]: value }
          const nextTypography = pruneTypographyDomain({
            ...current.typography,
            pairing: "custom",
            fonts: nextFonts,
          })
          commitDebounced({ ...current, typography: nextTypography })
        },

        clearDarkFontSlot: (slot) => {
          const current = get().themeState
          if (!current.typography.darkFonts?.[slot]) return
          const nextDark = { ...current.typography.darkFonts }
          delete nextDark[slot]
          const nextTypography = pruneTypographyDomain({
            ...current.typography,
            darkFonts: nextDark,
          })
          commitDebounced({ ...current, typography: nextTypography })
        },

        updateTypography: (patch) => {
          const current = get().themeState
          const nextTypography = pruneTypographyDomain({
            ...current.typography,
            ...patch,
          })
          commitDebounced({ ...current, typography: nextTypography })
        },

        setFrameEnvelope: (envelope) => {
          const current = get().themeState
          const coerced = coerceFrameEnvelopeSwitch(current.framing, envelope)
          commitDebounced({
            ...current,
            framing: {
              ...current.framing,
              envelope: coerced.envelope,
              header: coerced.header,
              footer: coerced.footer,
            },
          })
        },

        setFrameCap: (position, cap) => {
          const current = get().themeState
          const coerced = coerceFrameComposition(
            current.framing.envelope,
            position === "header" ? cap : current.framing.header,
            position === "footer" ? cap : current.framing.footer
          )
          commitDebounced({
            ...current,
            framing: {
              ...current.framing,
              header: coerced.header,
              footer: coerced.footer,
            },
          })
        },

        setFrameRecipe: (recipe) => {
          const current = get().themeState
          const tuple = FRAMING_RECIPES[recipe]
          commitDebounced({
            ...current,
            framing: {
              ...current.framing,
              envelope: tuple.envelope,
              header: tuple.header,
              footer: tuple.footer,
            },
          })
        },

        updateFraming: (patch) => {
          const current = get().themeState
          const nextFraming = pruneFramingDomain({
            ...current.framing,
            ...patch,
          })
          commitDebounced({ ...current, framing: nextFraming })
        },

        updateFinish: (patch) => {
          const current = get().themeState
          const nextFinish = pruneFinishDomain({
            ...current.finish,
            ...patch,
          })
          commitDebounced({ ...current, finish: nextFinish })
        },

        updateShadowParam: (key, value, mode) => {
          const current = get().themeState
          const targetMode = mode ?? current.currentMode
          const nextShadows = updateCustomShadowScale(
            current.finish.shadows,
            key,
            value,
            targetMode
          )
          commitDebounced({
            ...current,
            finish: pruneFinishDomain({
              ...current.finish,
              shadows: nextShadows,
            }),
          })
        },

        clearCustomShadows: () => {
          const current = get().themeState
          if (!current.finish.shadows) return
          const rest = { ...current.finish }
          delete rest.shadows
          commitDebounced({ ...current, finish: rest })
        },

        syncShadowGeometryModes: () => {
          const current = get().themeState
          const shadows = current.finish.shadows
          if (!shadows) return
          const activeSpec = shadows[current.currentMode]
          const nextBlur = activeSpec.blur ?? shadows.blur
          const nextSpread = activeSpec.spread ?? shadows.spread
          const nextOffsetX = activeSpec.offsetX ?? shadows.offsetX
          const nextOffsetY = activeSpec.offsetY ?? shadows.offsetY
          const cleanLight = {
            color: shadows.light.color,
            opacity: shadows.light.opacity,
          }
          const cleanDark = {
            color: shadows.dark.color,
            opacity: shadows.dark.opacity,
          }
          const nextShadows: CustomShadowScale = {
            blur: nextBlur,
            spread: nextSpread,
            offsetX: nextOffsetX,
            offsetY: nextOffsetY,
            light: cleanLight,
            dark: cleanDark,
          }
          commitAtomic({
            ...current,
            finish: pruneFinishDomain({
              ...current.finish,
              shadows: nextShadows,
            }),
          })
        },

        updateInteraction: (patch) => {
          const current = get().themeState
          const nextInteraction = pruneInteractionDomain({
            ...current.interaction,
            ...patch,
          })
          commitDebounced({ ...current, interaction: nextInteraction })
        },

        resetRecipeDefaults: (domain) => {
          const current = get().themeState
          const nextState = clearDomainPins(current, domain)
          if (nextState === current) return
          commitAtomic(nextState)
        },

        resetToCurrentPreset: () => {
          const current = get().themeState
          const targetId =
            current.presetId !== null && hasPreset(current.presetId)
              ? current.presetId
              : getDefaultPresetId()
          const resolved = resolvePreset(targetId)
          const { themeState, presetBaseline } = putOnPreset(
            targetId,
            resolved,
            current.currentMode
          )
          commitAtomic(themeState, { presetBaseline })
        },

        undo: () => {
          const history = get().history
          if (history.length === 0) return
          const currentThemeState = get().themeState
          const previousEntry = history[history.length - 1]!
          const limit = usePreferencesStore.getState().historyLimit
          const restoredState: ThemeState = {
            ...previousEntry.state,
            currentMode: currentThemeState.currentMode,
          }
          set({
            themeState: restoredState,
            previewThemeState: null,
            history: history.slice(0, -1),
            future: [
              { state: currentThemeState, timestamp: Date.now() },
              ...get().future,
            ].slice(0, limit),
          })
        },

        redo: () => {
          const future = get().future
          if (future.length === 0) return
          const currentThemeState = get().themeState
          const nextEntry = future[0]!
          const limit = usePreferencesStore.getState().historyLimit
          const restoredState: ThemeState = {
            ...nextEntry.state,
            currentMode: currentThemeState.currentMode,
          }
          set({
            themeState: restoredState,
            previewThemeState: null,
            history: trimHistory(
              [
                ...get().history,
                { state: currentThemeState, timestamp: Date.now() },
              ],
              limit
            ),
            future: future.slice(1),
          })
        },

        setCurrentMode: (mode) => {
          const current = get().themeState
          if (current.currentMode === mode) return
          const currentPreview = get().previewThemeState
          set({
            themeState: { ...current, currentMode: mode },
            ...(currentPreview
              ? { previewThemeState: { ...currentPreview, currentMode: mode } }
              : {}),
          })
        },

        importThemeStyles: (payload, { replace = false } = {}) => {
          const current = get().themeState
          const defaultId = getDefaultPresetId()
          const baseState: ThemeState = replace
            ? putOnPreset(
                defaultId,
                resolvePreset(defaultId),
                current.currentMode
              ).themeState
            : current
          const nextState = mergeImportedPayload(baseState, payload)
          commitAtomic(nextState)
        },

        adoptDefaultPreset: (presetId) => {
          const {
            restoredFromStorage,
            history,
            future,
            themeState: current,
          } = get()
          if (restoredFromStorage || history.length > 0 || future.length > 0) {
            return
          }
          if (!hasPreset(presetId)) return
          const resolved = resolvePreset(presetId)
          if (!shouldAdoptPreset(current, presetId, resolved)) return
          set({
            ...putOnPreset(presetId, resolved, current.currentMode),
            previewThemeState: null,
          })
        },

        refreshUntouchedPreset: () => {
          const { themeState: current, presetBaseline } = get()
          if (current.presetId === null || !hasPreset(current.presetId)) return
          const resolved = resolvePreset(current.presetId)
          if (!isUntouchedPreset(current, presetBaseline, resolved)) return
          if (isDeepEqual(comparableOf(current), resolved)) {
            if (!presetBaseline) {
              set({ presetBaseline: baselineOf(current) })
            }
            return
          }
          set({
            ...putOnPreset(current.presetId, resolved, current.currentMode),
            previewThemeState: null,
          })
        },

        setHistoryLimit: (limit) => {
          usePreferencesStore.setState({ historyLimit: limit })
          const history = get().history
          if (history.length > limit) {
            set({ history: history.slice(-limit) })
          }
        },

        resetAllData: () => {
          const presetId = getDefaultPresetId()
          const resolved = resolvePreset(presetId)
          set({
            ...putOnPreset(presetId, resolved, get().themeState.currentMode),
            previewThemeState: null,
            history: [],
            future: [],
            restoredFromStorage: false,
          })
        },

        setFamilyOverride: <
          F extends ComponentFamilyId,
          K extends FamilyOverrideKey<F>,
        >(
          family: F,
          key: K,
          value: FamilyOverrideValue<F, K>
        ) => {
          const current = get().themeState
          const existing = current.familyOverrides[family]
          const nextFamily = { ...(existing ?? {}), [key]: value }
          const nextFamilyOverrides = pruneFamilyOverrides({
            ...current.familyOverrides,
            [family]: nextFamily,
          })
          commitDebounced({ ...current, familyOverrides: nextFamilyOverrides })
        },

        resetFamilyOverride: <
          F extends ComponentFamilyId,
          K extends FamilyOverrideKey<F>,
        >(
          family: F,
          key: K
        ) => {
          const current = get().themeState
          const existing = current.familyOverrides[family]
          if (!existing || !(key in existing)) return
          const nextFamily: Record<string, unknown> = { ...existing }
          delete nextFamily[key]
          const nextFamilyOverrides = pruneFamilyOverrides({
            ...current.familyOverrides,
            [family]: nextFamily as ThemeFamilyOverrides[F],
          })
          commitDebounced({ ...current, familyOverrides: nextFamilyOverrides })
        },

        resetFamilyOverrides: (family) => {
          const current = get().themeState
          if (!current.familyOverrides[family]) return
          const next = { ...current.familyOverrides }
          delete next[family]
          commitAtomic({ ...current, familyOverrides: next })
        },

        resetFamilyChildOverrides: (family) => {
          const current = get().themeState
          const next = { ...current.componentOverrides }
          let changed = false
          for (const compId of Object.keys(next) as ComponentOverrideId[]) {
            if (COMPONENT_OVERRIDE_REGISTRY[compId]?.family === family) {
              delete next[compId]
              changed = true
            }
          }
          if (!changed) return
          commitAtomic({ ...current, componentOverrides: next })
        },

        resetAllFamilyOverrides: () => {
          const current = get().themeState
          if (Object.keys(current.familyOverrides).length === 0) return
          commitAtomic({ ...current, familyOverrides: {} })
        },

        resetAllScopeOverrides: () => {
          const current = get().themeState
          if (
            Object.keys(current.familyOverrides).length === 0 &&
            Object.keys(current.componentOverrides).length === 0
          ) {
            return
          }
          commitAtomic({
            ...current,
            familyOverrides: {},
            componentOverrides: {},
          })
        },

        setComponentOverride: <
          C extends ComponentOverrideId,
          K extends ComponentOverrideKey<C>,
        >(
          component: C,
          key: K,
          value: ComponentOverrideValue<C, K>
        ) => {
          const current = get().themeState
          const existing = current.componentOverrides[component]
          const nextComponent = { ...(existing ?? {}), [key]: value }
          const nextComponentOverrides = pruneComponentOverrides({
            ...current.componentOverrides,
            [component]: nextComponent,
          })
          commitDebounced({
            ...current,
            componentOverrides: nextComponentOverrides,
          })
        },

        resetComponentOverride: <
          C extends ComponentOverrideId,
          K extends ComponentOverrideKey<C>,
        >(
          component: C,
          key: K
        ) => {
          const current = get().themeState
          const existing = current.componentOverrides[component]
          if (!existing || !(key in existing)) return
          const nextComponent: Record<string, unknown> = { ...existing }
          delete nextComponent[key]
          const nextComponentOverrides = pruneComponentOverrides({
            ...current.componentOverrides,
            [component]: nextComponent as ThemeComponentOverrides[C],
          })
          commitDebounced({
            ...current,
            componentOverrides: nextComponentOverrides,
          })
        },

        resetComponentOverrides: (component) => {
          const current = get().themeState
          if (!current.componentOverrides[component]) return
          const next = { ...current.componentOverrides }
          delete next[component]
          commitAtomic({ ...current, componentOverrides: next })
        },

        resetAllComponentOverrides: () => {
          const current = get().themeState
          if (Object.keys(current.componentOverrides).length === 0) return
          commitAtomic({ ...current, componentOverrides: {} })
        },

        applyHarmonizePatch: (patch) => {
          if (
            !patch.color &&
            !patch.typography &&
            !patch.framing &&
            !patch.finish &&
            !patch.interaction &&
            !patch.familyOverrides &&
            !patch.componentOverrides
          ) {
            return
          }
          const current = get().themeState
          let nextFamilyOverrides: ThemeFamilyOverrides =
            current.familyOverrides
          if (patch.familyOverrides) {
            const merged: Record<string, Record<string, unknown>> = {}
            for (const [family, existing] of Object.entries(
              current.familyOverrides
            )) {
              if (existing) {
                merged[family] = { ...(existing as Record<string, unknown>) }
              }
            }
            for (const [family, value] of Object.entries(
              patch.familyOverrides
            )) {
              if (value === undefined) {
                delete merged[family]
              } else {
                const nextFamily: Record<string, unknown> = {
                  ...(merged[family] ?? {}),
                }
                for (const [key, entryVal] of Object.entries(
                  value as Record<string, unknown>
                )) {
                  if (entryVal === undefined) delete nextFamily[key]
                  else nextFamily[key] = entryVal
                }
                merged[family] = nextFamily
              }
            }
            nextFamilyOverrides = pruneFamilyOverrides(
              merged as ThemeFamilyOverrides
            )
          }

          const mergedPayload = mergeImportedPayload(current, {
            color: patch.color,
            typography: patch.typography,
            framing: patch.framing,
            finish: patch.finish,
            interaction: patch.interaction,
            componentOverrides: patch.componentOverrides,
          })
          const nextState: ThemeState = patch.familyOverrides
            ? { ...mergedPayload, familyOverrides: nextFamilyOverrides }
            : mergedPayload
          commitAtomic(nextState)
        },
      }
    },
    createPersistOptions<
      EditorStore,
      ReturnType<typeof toPersistedEditorState>
    >({
      name: getStorageKeys().editor,
      version: EDITOR_STATE_VERSION,
      partialize: toPersistedEditorState,
      merge: (persistedState): EditorStore =>
        mergeEditorState(persistedState, useEditorStore.getInitialState(), {
          mode: getActiveHydrationMode(defaultThemeState.currentMode),
        }),
    })
  )
)
