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
// - Pure domain transitions and merge helpers live in `./editor-transitions`.
//
// See: packages/themer/ARCHITECTURE.md (EditorStore)

import { create } from "zustand"
import { persist } from "zustand/middleware"
import { EDITOR_STATE_VERSION, getStorageKeys } from "../config/constants"
import { defaultHSLAdjustments, defaultThemeState } from "../config/defaults"
import { getExtraColorKeys } from "../config/extra-colors"
import { hasPalette, resolveColorPalette } from "../config/palettes"
import {
  collapseAppliedMix,
  getDefaultPresetId,
  hasPreset,
  resolvePreset,
} from "../config/presets"
import {
  pruneComponentOverrides,
  pruneDarkFonts,
  pruneFamilyOverrides,
  pruneFinishDomain,
  pruneFramingDomain,
  pruneInteractionDomain,
  pruneTypographyDomain,
} from "../config/theme-normalization"
import { TYPOGRAPHY_PAIRING_FONTS } from "../config/typography-pairings"
import {
  comparableOf,
  isUntouchedPreset,
  shouldAdoptPreset,
} from "../selectors/editor-selectors"
import type {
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
  PresetBaseline,
  ThemeColorDomain,
  ThemeComponentOverrides,
  ThemeDomain,
  ThemeFamilyOverrides,
  ThemeState,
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
  deriveBrandAccent,
  isColorRoleAffectedByActiveTransforms,
} from "../utils/color-transforms"
import { isDeepEqual } from "../utils/deep-equal"
import {
  isSidebarColorKey,
  resolveEffectiveColor,
} from "../utils/effective-color"
import {
  applyHarmonizePatchToState,
  applyReversibleColorTransforms,
  applySingleColorEdit,
  clearDomainPins,
  mergeImportedPayload,
  normalizeThemeSnapshot,
  putOnPreset,
  reduceScopedPreset,
  unbindSyncedSidebarOnColor,
  updateCustomShadowScale,
  withOptionalAppliedMix,
} from "./editor-transitions"
import {
  baselineOf,
  createPersistOptions,
  getActiveHydrationMode,
  mergeEditorState,
  toPersistedEditorState,
  withoutPersistingTransient,
} from "./persisted-state"
import { usePreferencesStore } from "./preferences-store"

export { reduceScopedPreset } from "./editor-transitions"

function trimHistory(history: HistoryEntry[], limit: number): HistoryEntry[] {
  return history.length > limit ? history.slice(-limit) : history
}

function pushHistoryEntry(
  history: HistoryEntry[],
  previous: ThemeState,
  previousBaseline: PresetBaseline | null,
  timestamp: number,
  atomic = false
): HistoryEntry[] {
  const limit = usePreferencesStore.getState().historyLimit
  const entry: HistoryEntry = atomic
    ? {
        state: previous,
        presetBaseline: previousBaseline,
        timestamp,
        atomic: true,
      }
    : { state: previous, presetBaseline: previousBaseline, timestamp }
  return trimHistory([...history, entry], limit)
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
        const lastEntry = currentHistory.at(-1) ?? null
        const debounceMs = usePreferencesStore.getState().historyDebounceMs

        const shouldAddHistory =
          !lastEntry ||
          lastEntry.atomic === true ||
          debounceMs === 0 ||
          currentTime - lastEntry.timestamp >= debounceMs

        const nextHistory = shouldAddHistory
          ? pushHistoryEntry(
              currentHistory,
              oldThemeState,
              get().presetBaseline,
              currentTime
            )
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
          get().presetBaseline,
          Date.now(),
          true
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
          const activeMode = mode ?? current.currentMode
          // Direct edit of a synced sidebar swatch unbinds atomically in one
          // non-debounced undo step.
          if (
            current.color.regionPolarity === "synced-sidebar" &&
            isSidebarColorKey(key)
          ) {
            const unbound = unbindSyncedSidebarOnColor(current.color)
            const edited = applySingleColorEdit(unbound, activeMode, key, value)
            commitAtomic({ ...current, color: edited })
            return
          }
          // When explicit `mode` is omitted under `inverted-sidebar` or
          // `inverted-overlays`, route edits to the owning mode/token so the
          // rendered colour actually updates.
          const resolved =
            mode === undefined
              ? resolveEffectiveColor(current, activeMode, key)
              : null
          const targetMode = resolved ? resolved.ownerMode : activeMode
          const targetKey = resolved ? resolved.ownerToken : key

          const willBake =
            current.color.checkpoint !== undefined &&
            isColorRoleAffectedByActiveTransforms(targetKey, current.color)
          const nextColor = applySingleColorEdit(
            current.color,
            targetMode,
            targetKey,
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
          const previousEntry = history.at(-1)
          if (!previousEntry) return
          const currentThemeState = get().themeState
          const currentPresetBaseline = get().presetBaseline
          const limit = usePreferencesStore.getState().historyLimit
          const restoredState: ThemeState = {
            ...previousEntry.state,
            currentMode: currentThemeState.currentMode,
          }
          set({
            themeState: restoredState,
            presetBaseline: previousEntry.presetBaseline,
            previewThemeState: null,
            history: history.slice(0, -1),
            future: [
              {
                state: currentThemeState,
                presetBaseline: currentPresetBaseline,
                timestamp: Date.now(),
              },
              ...get().future,
            ].slice(0, limit),
          })
        },

        redo: () => {
          const future = get().future
          const nextEntry = future[0]
          if (!nextEntry) return
          const currentThemeState = get().themeState
          const currentPresetBaseline = get().presetBaseline
          const limit = usePreferencesStore.getState().historyLimit
          const restoredState: ThemeState = {
            ...nextEntry.state,
            currentMode: currentThemeState.currentMode,
          }
          set({
            themeState: restoredState,
            presetBaseline: nextEntry.presetBaseline,
            previewThemeState: null,
            history: trimHistory(
              [
                ...get().history,
                {
                  state: currentThemeState,
                  presetBaseline: currentPresetBaseline,
                  timestamp: Date.now(),
                },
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
          // Replace starts from the neutral built-in `"default"` baseline so
          // omitted optional fields never inherit Host `defaultPreset` pins.
          const baseState: ThemeState = replace
            ? { ...defaultThemeState, currentMode: current.currentMode }
            : current
          const nextState = mergeImportedPayload(baseState, payload)
          commitAtomic(
            nextState,
            replace ? { presetBaseline: null } : undefined
          )
        },

        applyThemeSnapshot: (nextSnapshot) => {
          const current = get().themeState
          const nextState = normalizeThemeSnapshot(
            nextSnapshot,
            current.currentMode
          )
          commitAtomic(nextState, { presetBaseline: null })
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
          const nextState = applyHarmonizePatchToState(get().themeState, patch)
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
      shouldSeedCache: (state, rawState) =>
        state.restoredFromStorage &&
        typeof rawState.resolvedRestore === "object" &&
        rawState.resolvedRestore !== null,
      merge: (persistedState): EditorStore =>
        mergeEditorState(persistedState, useEditorStore.getInitialState(), {
          mode: getActiveHydrationMode(defaultThemeState.currentMode),
        }),
    })
  )
)
